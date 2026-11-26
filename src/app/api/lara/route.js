// Lara's brain: POST /api/lara streams one reply from Claude.
//
// The browser sends the whole conversation (Claude's API keeps no memory between
// requests). Each request runs a small loop: Claude answers, or uses a tool
// (search Oneg's pages, search or read the web, or ask the person a question),
// we run the tool and send the result back, until Claude has finished the turn.
// Everything is streamed to the browser as one JSON object per line:
//   {type:"step", kind, label}       a tool Lara is using (shown as she works)
//   {type:"text", text}              part of her reply
//   {type:"ask", id, question, options, pending}  a question with tappable options
//   {type:"sources", items}          web pages she quoted
//   {type:"turn", messages}          the exact messages to add to the history
//   {type:"error", code}             busy | not_configured | refused | failed | too_many
//   {type:"done"}
//
// The history is append-only: the browser keeps Claude's messages exactly as
// they came back (thinking blocks included) and never edits earlier turns, which
// Claude requires for its saved reasoning, and which keeps the prompt cache warm.

import Anthropic from "@anthropic-ai/sdk";
import { hasLocale } from "@/i18n/config";
import { laraSystemPrompt } from "@/lib/lara/system-prompt";
import { searchOneg } from "@/lib/lara/oneg-search";

export const runtime = "nodejs";

const MODEL = "claude-opus-5-5";
const MAX_LOOPS = 8; // tool rounds per reply, so a runaway turn can't loop forever

// Declared in the same order on every request so Claude's prompt cache keeps working
const TOOLS = [
  { type: "web_search_20260209", name: "web_search", max_uses: 5 },
  { type: "web_fetch_20260209", name: "web_fetch", max_uses: 3 },
  {
    name: "search_oneg",
    description:
      "Search Oneg's own pages and services. Call this whenever you suggest a next step on Oneg (finding a doctor, booking a consultation, the Oneg Health Care Wallet, health records, prescriptions, the health library, emergency and nearby hospitals, help, or pages for doctors and hospitals), and link to the URLs it returns. Returns page titles, sections and URLs. It does not list individual doctors.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "A few words describing what the person needs, e.g. 'book a video consultation' or 'pay with M-Pesa'." },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "ask_user",
    description:
      "Ask the person ONE short question and offer 2 to 4 answers they can tap; they can also type their own. Use it when you need more details before you can advise safely (for example how long a symptom has lasted, how severe it is, their age, or whether they are pregnant). Your turn ends after this call and their answer comes back as the result. Never use it before telling someone to get emergency help.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        question: { type: "string", description: "The question, in the person's language." },
        options: {
          type: "array",
          items: { type: "string" },
          minItems: 2,
          maxItems: 4,
          description: "2 to 4 short answers, in the person's language.",
        },
      },
      required: ["question", "options"],
      additionalProperties: false,
    },
  },
  {
    name: "read_planner",
    description:
      "Read the person's Oneg Planner: today's date and time where they are, the people whose plans they keep (id \"me\" is them; the others are family), their own doctors with the hours each sees patients, and their plans from yesterday on (each with its id, title, kind, who it's for, date, start and end time, place or meeting link, and doctor). Call it before answering anything about their schedule, and before adding, changing or removing a plan.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "add_plan",
    description:
      "Add one plan to the person's Planner, when they ask you to. Use local dates and 24-hour times. Check read_planner first: with one of their doctors, keep inside that doctor's hours and off their other plans with that doctor. For something repeated (a medicine twice a day for a week), add each one separately, at most 14.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "What it is, short, in the person's language, e.g. 'Dentist check-up'." },
        kind: { type: "string", enum: ["appointment", "checkup", "therapy", "programme", "medicine", "meeting", "other"] },
        date: { type: "string", description: "YYYY-MM-DD" },
        start: { type: "string", description: "HH:MM, 24-hour" },
        end: { type: "string", description: "HH:MM, 24-hour, after start" },
        who: { type: "string", description: "The id of who it's for, from read_planner (\"me\" for the person)." },
        doctor_id: { type: "string", description: "One of their doctors' ids from read_planner, if it's with one of them." },
        place: { type: "string", description: "Hospital, clinic or address." },
        link: { type: "string", description: "A meeting's https link (Zoom, Google Meet…), only if the person gave one." },
        guests: { type: "array", items: { type: "string" }, description: "Meeting guests' email addresses, only ones the person gave." },
        note: { type: "string" },
        remind_minutes: { type: ["integer", "null"], enum: [null, 0, 10, 60, 1440], description: "Remind this many minutes before (null for none). 60 if they don't say." },
      },
      required: ["title", "kind", "date", "start", "end"],
      additionalProperties: false,
    },
  },
  {
    name: "change_plan",
    description: "Change a plan in the person's Planner, by its id from read_planner, when they ask. Send only what changes.",
    eager_input_streaming: true,
    input_schema: {
      type: "object",
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        kind: { type: "string", enum: ["appointment", "checkup", "therapy", "programme", "medicine", "meeting", "other"] },
        date: { type: "string", description: "YYYY-MM-DD" },
        start: { type: "string", description: "HH:MM, 24-hour" },
        end: { type: "string", description: "HH:MM, 24-hour" },
        who: { type: "string" },
        doctor_id: { type: ["string", "null"] },
        place: { type: "string" },
        link: { type: "string" },
        guests: { type: "array", items: { type: "string" } },
        note: { type: "string" },
        remind_minutes: { type: ["integer", "null"], enum: [null, 0, 10, 60, 1440] },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_plan",
    description: "Remove a plan from the person's Planner, by its id from read_planner. Only when they clearly ask; if more than one plan could be the one they mean, ask which first.",
    eager_input_streaming: true,
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
  },
];

// ── The Planner, as the browser sent it, and the plans Lara adds, changes or removes ──
const PLAN_KINDS = ["appointment", "checkup", "therapy", "programme", "medicine", "meeting", "other"];
const REMIND = [null, 0, 10, 60, 1440];
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isTime = (s) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const minutesOf = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
function isDate(s) {
  const m = typeof s === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}
const isHttps = (s) => typeof s === "string" && /^https:\/\/[^\s]+$/i.test(s) && s.length <= 500;
const isEmail = (s) => typeof s === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 200;

// what the browser sent, kept to its expected shape (it's the person's own data, but still checked)
function cleanPlanner(raw) {
  if (!raw || typeof raw !== "object" || JSON.stringify(raw).length > 80000) return null;
  const arr = (v) => (Array.isArray(v) ? v : []);
  return {
    now: str(raw.now, 120),
    today: isDate(raw.today) ? raw.today : "",
    people: arr(raw.people).slice(0, 20).map((p) => ({ id: str(p?.id, 64), name: str(p?.name, 60) })).filter((p) => p.id),
    doctors: arr(raw.doctors)
      .slice(0, 50)
      .map((d) => ({ id: str(d?.id, 64), name: str(d?.name, 80), specialty: str(d?.specialty, 80), place: str(d?.place, 120), hours: str(d?.hours, 300) }))
      .filter((d) => d.id),
    plans: arr(raw.plans)
      .slice(0, 100)
      .map((p) => ({
        id: str(p?.id, 64),
        title: str(p?.title, 120),
        kind: PLAN_KINDS.includes(p?.kind) ? p.kind : "other",
        who: str(p?.who, 64) || "me",
        date: isDate(p?.date) ? p.date : "",
        start: isTime(p?.start) ? p.start : "",
        end: isTime(p?.end) ? p.end : "",
        place: str(p?.place, 200) || undefined,
        link: isHttps(p?.link) ? p.link : undefined,
        doctor_id: str(p?.doctor_id, 64) || undefined,
        note: str(p?.note, 500) || undefined,
      }))
      .filter((p) => p.id && p.date),
  };
}

// a plan from Lara's input → { plan } in the browser's shape, or { error }
function planFrom(input, planner, base = null) {
  const merged = { ...(base ?? {}), ...input };
  const title = str(merged.title, 120);
  if (!title) return { error: "title is required" };
  const kind = merged.kind ?? "appointment";
  if (!PLAN_KINDS.includes(kind)) return { error: "unknown kind" };
  if (!isDate(merged.date)) return { error: "date must be YYYY-MM-DD" };
  if (!isTime(merged.start) || !isTime(merged.end)) return { error: "start and end must be HH:MM" };
  if (minutesOf(merged.end) <= minutesOf(merged.start)) return { error: "end must be after start" };
  const who = merged.who ?? "me";
  if (who !== "me" && !planner.people.some((p) => p.id === who)) return { error: `no one with id ${who}` };
  const doctorId = merged.doctor_id ?? null;
  if (doctorId && !planner.doctors.some((d) => d.id === doctorId)) return { error: `no doctor with id ${doctorId}` };
  if (merged.link && !isHttps(merged.link)) return { error: "link must start with https://" };
  const guests = Array.isArray(merged.guests) ? merged.guests : [];
  if (guests.some((g) => !isEmail(g)) || guests.length > 20) return { error: "guests must be up to 20 email addresses" };
  const remind = merged.remind_minutes === undefined ? 60 : merged.remind_minutes;
  if (!REMIND.includes(remind)) return { error: "remind_minutes must be null, 0, 10, 60 or 1440" };
  const meeting = kind === "meeting";
  return {
    plan: {
      title,
      kind,
      who,
      date: merged.date,
      startHour: Math.floor(minutesOf(merged.start) / 60),
      startMin: minutesOf(merged.start) % 60,
      endHour: Math.floor(minutesOf(merged.end) / 60),
      endMin: minutesOf(merged.end) % 60,
      place: str(merged.place, 200),
      note: str(merged.note, 1000),
      link: meeting && merged.link ? merged.link : "",
      guests: meeting ? guests : [],
      doctorId: meeting || !["programme", "medicine"].includes(kind) ? doctorId : null,
      remind,
    },
  };
}
// for a change, only the fields Lara sent (so a plan's reminder or guests stay as they were)
const CHANGED_FIELDS = {
  title: ["title"],
  kind: ["kind", "doctorId", "link", "guests"],
  date: ["date"],
  start: ["startHour", "startMin"],
  end: ["endHour", "endMin"],
  who: ["who"],
  doctor_id: ["doctorId"],
  place: ["place"],
  link: ["link"],
  guests: ["guests"],
  note: ["note"],
  remind_minutes: ["remind"],
};
function changedOnly(input, plan) {
  const out = {};
  for (const key of Object.keys(input)) for (const field of CHANGED_FIELDS[key] ?? []) out[field] = plan[field];
  return out;
}

// the browser's plan → the shape read_planner shows, so later calls in the same reply see it
const pad2 = (n) => String(n).padStart(2, "0");
const asListed = (id, p) => ({
  id,
  title: p.title,
  kind: p.kind,
  who: p.who,
  date: p.date,
  start: `${pad2(p.startHour)}:${pad2(p.startMin)}`,
  end: `${pad2(p.endHour)}:${pad2(p.endMin)}`,
  place: p.place || undefined,
  link: p.link || undefined,
  doctor_id: p.doctorId || undefined,
  note: p.note || undefined,
});

// ── Light abuse protection until sign-in exists: requests per IP per 10 minutes ──
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 40;
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_REQUESTS;
}

// The conversation must be a list of user/assistant messages ending with the person's turn
function validHistory(messages) {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 200) return false;
  if (messages.at(-1).role !== "user" || messages[0].role !== "user") return false;
  return messages.every(
    (m) =>
      m &&
      (m.role === "user" || m.role === "assistant") &&
      (typeof m.content === "string" || Array.isArray(m.content))
  );
}

const isQuery = (input) => input && typeof input.query === "string" && input.query.trim().length > 0;
const isAsk = (input) =>
  input &&
  typeof input.question === "string" &&
  input.question.trim() &&
  Array.isArray(input.options) &&
  input.options.length >= 1 &&
  input.options.every((o) => typeof o === "string");

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const lang = hasLocale(body?.lang) ? body.lang : "en";
  const history = body?.messages;
  // the person's Planner, from their browser (null if it didn't send one)
  const planner = cleanPlanner(body?.planner);
  if (!validHistory(history)) return Response.json({ error: "bad_request" }, { status: 400 });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const limited = tooMany(ip);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          // the browser stopped reading (it pressed stop or closed the panel)
        }
      };
      const finish = () => {
        send({ type: "done" });
        controller.close();
      };

      if (limited) {
        send({ type: "error", code: "too_many" });
        return finish();
      }

      let client;
      try {
        client = new Anthropic();
      } catch {
        send({ type: "error", code: "not_configured" });
        return finish();
      }

      const convo = [...history];
      const added = []; // messages this request adds to the history, sent back at the end
      const sources = new Map();
      let wroteText = false;

      try {
        for (let loop = 0; loop < MAX_LOOPS; loop++) {
          let firstTextThisRound = true;
          const stream = client.beta.messages.stream(
            {
              model: MODEL,
              max_tokens: 32000,
              system: laraSystemPrompt(lang),
              tools: TOOLS,
              messages: convo,
              output_config: { effort: "medium" },
              cache_control: { type: "ephemeral" },
              // Saved chats replace old photos with a short note when the page reloads.
              // That changes the history, so Claude drops its saved reasoning from
              // before the change instead of rejecting the request.
              thinking: { type: "adaptive", block_binding: { prefix_mismatch_behavior: "drop_block" } },
              // If a safety check wrongly declines a health question, Anthropic retries
              // it on the model it recommends instead of failing the reply
              betas: ["server-side-fallback-2026-07-01", "thinking-binding-controls-2026-08-01"],
              fallbacks: "default",
            },
            { signal: request.signal }
          );

          stream.on("text", (text) => {
            // a blank line between what she wrote before and after using a tool
            if (firstTextThisRound && wroteText) send({ type: "text", text: "\n\n" });
            firstTextThisRound = false;
            wroteText = true;
            send({ type: "text", text });
          });

          stream.on("contentBlock", (block) => {
            if (block.type === "server_tool_use" && block.name === "web_search" && block.input?.query) {
              send({ type: "step", kind: "web", label: block.input.query });
            } else if (block.type === "server_tool_use" && block.name === "web_fetch" && block.input?.url) {
              send({ type: "step", kind: "read", label: hostOf(block.input.url) });
            } else if (block.type === "tool_use" && block.name === "search_oneg" && isQuery(block.input)) {
              send({ type: "step", kind: "oneg", label: block.input.query });
            } else if (block.type === "tool_use" && block.name === "read_planner") {
              send({ type: "step", kind: "planRead", label: "" });
            }
          });

          const message = await stream.finalMessage();
          const turn = { role: "assistant", content: message.content };
          convo.push(turn);
          added.push(turn);

          // keep the web pages her answer quotes, to list under the reply
          for (const block of message.content) {
            for (const c of block.type === "text" ? block.citations ?? [] : []) {
              if (c.type === "web_search_result_location" && c.url && !sources.has(c.url)) {
                sources.set(c.url, { url: c.url, title: c.title || hostOf(c.url) });
              }
            }
          }

          if (message.stop_reason === "refusal") {
            send({ type: "error", code: "refused" });
            break;
          }
          if (message.stop_reason === "pause_turn") continue; // a long web search: let it carry on

          const toolUses = message.content.filter((b) => b.type === "tool_use");
          if (toolUses.length === 0) break; // she's finished
          if (message.stop_reason === "max_tokens") {
            send({ type: "error", code: "failed" });
            break;
          }

          // Run the Oneg searches now; a question waits for the person's answer
          const results = [];
          let ask = null;
          for (const use of toolUses) {
            if (use.name === "ask_user" && isAsk(use.input) && !ask) {
              ask = use;
            } else if (use.name === "search_oneg" && isQuery(use.input)) {
              results.push({ type: "tool_result", tool_use_id: use.id, content: JSON.stringify(await searchOneg(lang, use.input.query)) });
            } else if (["read_planner", "add_plan", "change_plan", "remove_plan"].includes(use.name)) {
              // the Planner lives in the browser: read what it sent; changes go back to it to keep
              const reply = (content, isError) => results.push({ type: "tool_result", tool_use_id: use.id, content: JSON.stringify(content), ...(isError ? { is_error: true } : {}) });
              const input = use.input && typeof use.input === "object" ? use.input : {};
              if (!planner) reply({ error: "The Planner isn't available here. Ask the person to open Oneg's Planner." }, true);
              else if (use.name === "read_planner") reply(planner);
              else if (use.name === "add_plan") {
                const { plan, error } = planFrom(input, planner);
                if (error) reply({ error }, true);
                else {
                  const id = crypto.randomUUID();
                  planner.plans.push(asListed(id, plan));
                  send({ type: "plan", op: "add", plan: { ...plan, id } });
                  send({ type: "step", kind: "planAdd", label: plan.title });
                  reply({ added: asListed(id, plan) });
                }
              } else if (use.name === "change_plan") {
                const at = planner.plans.findIndex((p) => p.id === input.id);
                if (at < 0) reply({ error: `no plan with id ${input.id}` }, true);
                else {
                  const { id, ...changes } = input;
                  const { plan, error } = planFrom(changes, planner, planner.plans[at]);
                  if (error) reply({ error }, true);
                  else {
                    planner.plans[at] = asListed(id, plan);
                    send({ type: "plan", op: "change", plan: { id, ...changedOnly(changes, plan) } });
                    send({ type: "step", kind: "planChange", label: plan.title });
                    reply({ changed: planner.plans[at] });
                  }
                }
              } else {
                const at = planner.plans.findIndex((p) => p.id === input.id);
                if (at < 0) reply({ error: `no plan with id ${input.id}` }, true);
                else {
                  const [gone] = planner.plans.splice(at, 1);
                  send({ type: "plan", op: "remove", id: gone.id });
                  send({ type: "step", kind: "planRemove", label: gone.title });
                  reply({ removed: gone });
                }
              }
            } else {
              results.push({
                type: "tool_result",
                tool_use_id: use.id,
                is_error: true,
                content: JSON.stringify({ INVALID_INPUT: JSON.stringify(use.input) }),
              });
            }
          }

          if (ask) {
            // The person's answer is sent back with these results as the next message
            send({
              type: "ask",
              id: ask.id,
              question: ask.input.question,
              options: ask.input.options.slice(0, 4),
              pending: results,
            });
            break;
          }

          const toolTurn = { role: "user", content: results };
          convo.push(toolTurn);
          added.push(toolTurn);
        }

        if (sources.size) send({ type: "sources", items: [...sources.values()].slice(0, 6) });
        send({ type: "turn", messages: added });
      } catch (error) {
        if (request.signal.aborted) {
          // The person pressed stop: keep what was already finished, minus a last
          // tool call whose result never came (Claude rejects one left unanswered)
          const last = added.at(-1);
          if (last?.role === "assistant" && last.content.some((b) => b.type === "tool_use")) added.pop();
          send({ type: "turn", messages: added, stopped: true });
        } else if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
          send({ type: "error", code: "not_configured" });
        } else if (error instanceof Anthropic.RateLimitError || error instanceof Anthropic.InternalServerError) {
          send({ type: "error", code: "busy" });
        } else if (error instanceof Anthropic.APIError) {
          console.error("Lara: API error", error.status, error.message);
          send({ type: "error", code: error.status === 529 ? "busy" : "failed" });
        } else {
          console.error("Lara:", error);
          send({ type: "error", code: /api key|apiKey|credentials/i.test(String(error?.message)) ? "not_configured" : "failed" });
        }
      }
      try {
        finish();
      } catch {
        // the browser already went away
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

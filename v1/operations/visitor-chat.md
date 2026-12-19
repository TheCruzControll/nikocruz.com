# Ask Niko

## The idea

A visitor can ask “Why is there a runner?” and get a short answer with a link to the story. They can follow up with “Put him in red and give the hill a sunset.” The same hillside changes under the conversation. Someone else opening the site sees Niko’s published version.

Three related features have different scopes.

- A portfolio assistant helps people learn about Niko. You can recognize it by the links to supporting work.
- A conversational interface lets someone change what they see by asking for it.
- A shared editor would let people change what everyone sees. Only Niko has that capability.

Combine the first two. Keep a visible Undo action near the conversation.

## Where the answers come from

[site/chat.md](../site/chat.md) contains the default questions, answers and source links. In **Pages → Chat**, a published answer overrides its matching entry. An exact request for a named public project can also use the first sentence of its published card. Links to a case study point readers to the supporting material. Chat never presents the chapter text as a quotation from Niko.

The [local interpreter](../src/visit/guide.mjs) handles private or off-topic requests, contact, source links and scene commands before any model call. For a question about Niko, Ask automatically uses the same configured providers as Studio. There is no model selector. Only the current question (up to 260 characters) and an optional previous topic ID go to the Worker. The Worker selects up to 20 relevant entries from the approved [answer list](../site/chat.md) with published overrides, limited to 6,600 encoded bytes. Raw interviews, owner drafts and conversation history stay out of the prompt.

The [answer service](../server/answers.mjs) requests a short answer and up to three supporting topic IDs. It checks IDs, length, markup, web addresses and numerical claims. These checks cannot prove every sentence. Only the browser supplies links and executes page actions. The model has no search, file, publishing or editing tools. A missing fact gets an honest unknown response. A failed, disabled or exhausted provider falls back to a local reply labeled “From Niko’s notes.”

Two related questions appear below each answer. Clear conversation erases the visible thread and topic, while Reset restores the temporary visual changes. Reload clears both. The portfolio stores no transcript.

| Visitor request | What the browser can do |
| --- | --- |
| Change the page | Try a different sky, typeface or text size. |
| Change the hill | Grow grass and flowers, adjust wind, or add swallows and butterflies. |
| Change a resident | Change outfit color or speed. Make a human character wave or dance. |
| Undo or reset | Undo a request or restore the published page. Reload also clears the conversation. |

## Design vocabulary, in order of importance

| Term | Meaning and what to ask for |
| --- | --- |
| [Grounding](https://cloud.google.com/vertex-ai/generative-ai/docs/grounding/overview) | Base personal answers on a small set of approved public facts and case studies. Ask the assistant to acknowledge gaps. |
| [Allowlist](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html) | Only explicitly supported changes are possible. Name which style and scene properties a visitor may control. |
| [In-memory state](https://react.dev/learn/state-a-components-memory) | A page can remember an edit while it remains open. Keep the visitor’s version in that document alone. [Session storage survives reloads](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage), which would violate this brief. |
| [Structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs/) | Model responses can follow a fixed schema. Check source IDs against the selected notes and only render validated text. |
| [Citations](https://platform.claude.com/docs/en/build-with-claude/citations) | Connect a factual answer to its evidence. Put the relevant project or bio link directly below it. |
| [Retrieval](https://developers.openai.com/api/docs/guides/retrieval/) | Find the relevant material before answering. Limit the search to published biography, work and project information. |
| [Undo](https://docs.godotengine.org/en/stable/classes/class_undoredo.html) | Reverse one request as a single action, even when it changed several properties. |
| [Rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) | Bound how frequently someone can use hosted inference. Keep a separate hard ceiling on overall spend. |
| [Progressive enhancement](https://developer.mozilla.org/en-US/docs/Glossary/Progressive_Enhancement) | Preserve core functionality when something fails. Keep the site navigable and support common questions and commands locally. |

## What to borrow

**Museum audio guides** pair interpretation with the object in front of you. Borrow their short answers and object labels as citations. Visitors here can also change the exhibit.

**Game editors** let you test a scene in [Play mode](https://docs.unity3d.com/6000.0/Documentation/Manual/GameView.html) and leave it unchanged. Borrow temporary state and reset. Visitors get a deliberately limited set of actions.

## Implementation brief

Make Ask available to every visitor. Give it two jobs. Help visitors learn about Niko from his published work, and let them art-direct a temporary version of the page. Use a [docked right sidebar](chat-sidebar.md) on wide screens. On phones, give chat the screen with Back and View changes. Start with a few specific prompts that demonstrate both possibilities.

Answer questions about Niko’s work history, interests, process and individual projects with concise, verifiable answers and links. Be candid about missing or private information. Never impersonate Niko or make commitments on his behalf.

Turn creative requests into bounded changes to the actual page. Show each complete change, support Undo, Reset and cancellation, and leave the last valid state intact if a request fails. Restore the published page on reload. Never persist the transcript, edit Niko’s draft, publish a guest, change identity or contact information, or execute generated code.

Visitors need no account, API key or payment. Give hosted use a hard budget and local fallback. Keep controls usable by keyboard and touch. Preserve the normal About, Contact and project navigation.

Acceptance checks include an answer with evidence, an unsupported question, a combined visual request, an attempted permanent edit, a second independent browser, reload, undo, a failed provider request and an exhausted allowance.

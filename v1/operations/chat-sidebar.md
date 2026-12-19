# Ask about Niko, beside the work

The earlier chat floated above the portfolio. That covered the part of the page visitors were trying to change. The question “Make it sunset” exposes the difference between three possible designs.

- A **modal** takes over the current task. You have to dismiss it to use the page again.
- A **docked sidebar** gives the conversation its own column. You can see the sky change and keep playing with the scene.
- A **full-screen view** gives the conversation the whole phone screen. You need a reliable way to return to the same spot.

Use the sidebar when both things fit. Below 960 CSS pixels, move to the full-screen view.

## Vocabulary in order of impact

| Term | What it means here | What to ask for |
| --- | --- | --- |
| [Right sidebar](https://ui.shadcn.com/docs/components/radix/sidebar) | A panel sits along the right edge with a header, scrollable middle and footer. | Resize the portfolio beside the panel. Keep the hillside clickable. |
| [Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) | The layout adapts to available width without sideways scrolling. | Give phone chat the entire screen and test at 320 pixels. |
| [Message scroller](https://ui.shadcn.com/docs/components/base/message-scroller) | The message list follows new replies while the reader is at the end. | Preserve a reader’s place when they scroll up. Offer Jump to latest. |
| [Composer](https://ui.shadcn.com/docs/components/radix/textarea) | The composer holds an editable, multiline message before sending. | Let the textarea grow, support Shift+Enter, and keep Send above the keyboard. |
| [Suggestions](https://ui.shadcn.com/docs/ai-elements/base/suggestion) | A suggestion lets a visitor try a useful prompt with one tap. | Show examples for learning something and changing the current page. |
| [Sources](https://ai-sdk.dev/elements/components/sources) | An answer can link to the work or writing it draws on. | Keep each source next to the relevant answer. |
| [Stop](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot) | A person can cancel a request that is still running. | Replace Send with Stop and preserve the changes already applied. |
| [Disclosure](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/) | A control announces whether its content is expanded. | Give Ask an accessible name, expanded state and link to its panel. |
| [Complementary landmark](https://www.w3.org/WAI/ARIA/apg/patterns/landmarks/examples/complementary.html) | A labelled region helps people navigate between a page and related material. | Make the sidebar a named aside with free keyboard access to the page on desktop. |
| [Log](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA23) | A log announces messages as they arrive. | Read out new replies once and identify each speaker. |

## What to borrow

The [secondary side bar in VS Code](https://code.visualstudio.com/docs/agents/run/chat-view) leaves the thing you are working on in view. Borrow the separate column and its independent scrolling. One conversation is enough here. A list of sessions would suggest conversations survive reload.

[Lightroom’s before and after view](https://helpx.adobe.com/lightroom/desktop/organize-photos/compare-photos.html) helps an editor see the effect of a change. Borrow that immediacy for scene changes and let people undo an entire request. A single temporary page is enough to support that comparison.

## Implementation brief

Build Ask about Niko with shadcn/ui. On wide screens, dock it on the right and let the page and its interactive scene resize. On smaller screens, show full-screen chat with a visible Back button and support the browser’s Back gesture. Bring people back to the same position and focus. After a page edit, make View changes immediately available on phones.

Keep the conversation and unsent text when the visitor closes and reopens chat on the same page. Keep typing and a new answer from covering the latest message. Preserve the user’s reading position when they scroll up. Account for the software keyboard, orientation changes, and input method composition.

Show what is temporary. Keep Undo and Reset close to the composer. Keep hosted questions opt-in, explain where they go, and retain the local guide on failure. Discard visitor changes and conversation on reload. Keep private editing and published content separate. Only a verified owner gets the Edit shortcut.

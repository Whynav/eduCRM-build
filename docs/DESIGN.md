# Design

Everything is black, white and grey. **Yellow means a sealed contact, and nothing else. Red means blocked, and nothing else.** On a busy screen, eyes go to the one thing that matters: the number nobody can see.

![The desk: students on the left, the conversation in the middle, sealed contacts on the right](pictures/desk.png)

Counsellors use this all day, so it should feel familiar: list on the left, conversation in the middle, details on the right.

## Choices we made
| Choice | Why | What we didn't pick |
|---|---|---|
| Yellow for sealed contacts only | It looks like tape over a number, and stands out on a shared screen | Green reads as "done", blue reads as a button |
| Late replies in bold, not in colour | A second colour would weaken the yellow | Amber text or tags |
| One header row: pages on the left, roles as a switch on the right | Two rows of the same buttons read as one menu twice | A dropdown, which a visitor might never open |
| The cheapest way to reply comes first, with its price | Cost stays low without anyone thinking about it | A price list on another page |
| The tour lets you press real buttons | Being blocked yourself is clearer than reading about it | Cards that only describe |
| Links on the left of Control | The page is long, and a manager is often in a hurry | Tabs that hide sections |
| On a phone, one thing at a time | A list and a conversation don't fit side by side | A smaller copy of the laptop page |

## Rules we kept
- Colours, corners and shadows come from [`tokens.css`](../tokens.css).
- Geist for text, with IBM Plex Sans Devanagari for Hindi and Marathi.
- One black button in each area. Everything else is grey.
- Loading, empty and error screens say what to do next.
- Text contrast is at least 4.5 to 1, everything works from the keyboard, and buttons are at least 40px tall, or 44px on phones.
- Movement only when something changes, and none if the person has turned it off.
- Each student view carries the user's name, device and time, faint but readable in a photo.

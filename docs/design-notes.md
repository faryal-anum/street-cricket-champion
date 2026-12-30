# Design notes

## Who opens it and what happens in the first minute

Anyone who follows a cricket link: the page opens straight onto a floodlit stadium
with the scorebug already set. One press of **Bowl** starts the bowler's run-up, the
ball grows in perspective as it travels, and the player must choose drive, pull, cut
or defend before it arrives. A boundary triggers the crowd, a big SIX/FOUR call and
commentary, so the first minute already feels like a chase.

## Why this shape

- A 12-ball chase is a complete match in about two minutes, which suits sharing:
  finish, copy the scorecard, challenge a friend to beat it.
- Reading the delivery (not just reaction speed) is the skill: each of the 8
  delivery types has a natural shot, improvisation scores less, and defending or
  leaving is a real option when wickets matter.
- Timing is measured in milliseconds against ball arrival, so the logic is exact
  and unit testable without the canvas.

## Honest scope

- All art is original and drawn in code; advertising boards use invented generic
  words, no real brands, teams or players.
- The social preview is drawn preview art in the same style, not a screenshot.
- Sound is simple WebAudio tones, optional and failure-safe.

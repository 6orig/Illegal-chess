/* Illegal Chess: trash talk. Bots roast you (PG-13, all in good fun).
   Trash.line(botId, event) → a random line, avoiding recent repeats.
   Trash.TAUNTS: quick-chat taunts for online games. */
(function () {
  'use strict';
  const ANY = {
    start: [
      "Hope you stretched. This won't take long.",
      "I've seen your games. Bold of you to show up.",
      'Let me guess: you just learned how the horsey moves?',
      "Don't worry, I'll go easy on you. That's a lie.",
      'Ready to lose? Great, let us begin.',
    ],
    youBlunder: [
      'LOL. Did you mean to do that?',
      'Thank you for the free gift!',
      "I'd say nice move, but my mom said not to lie.",
      'Was that a move or a cry for help?',
      'Bro is playing with his eyes closed.',
      'You call that a plan? I call that a donation.',
      'Even my calculator is laughing.',
      'Oof. That one hurt to watch.',
    ],
    youMiss: [
      "You had something there. You didn't see it. Classic.",
      'So close to being good. So close.',
      'Missed it. Like your last three brain cells.',
      'There was a better move. There usually is, for you.',
    ],
    youGreat: [
      'Okay, lucky shot.',
      "Fine. That was decent. Don't get used to it.",
      'Did someone tell you that move?',
      "Wow, you found a good move. Should I call the news?",
      "Even a broken clock is right twice a day.",
    ],
    botCaptures: [
      "Yoink. That's mine now.",
      "Thanks, I'll take that.",
      'Say goodbye to your little friend.',
      'Collecting pieces like Pokémon cards.',
      'Another one for the trophy shelf.',
    ],
    botTakesQueen: [
      'YOUR QUEEN. IS. MINE.',
      'Queen down! How does that feel?',
      'Your queen has left the chat.',
    ],
    youCapture: [
      "I let you have that. It's called strategy.",
      "Whatever, I didn't need that piece.",
      'Enjoy it while it lasts.',
      "That was bait. Obviously.",
    ],
    botCheck: [
      'Check! Knock knock, who is there? Pain.',
      "Check. Run, little king, run.",
      'Your king looks nervous.',
      "Check. I can smell the fear.",
    ],
    friendlyFire: [
      'Did you just eat your own piece? Iconic.',
      'Friendly fire! I love this for you.',
      "Wow. You're doing my job for me.",
    ],
    slow: [
      'Any day now...',
      'Take your time. I have all century.',
      'Did you fall asleep?',
      'The board is not going to solve itself.',
      'Are you googling moves?',
    ],
    undo: [
      'A takeback? Coward.',
      'Undo, undo... if only life was that easy for you.',
      "Sure, take it back. It won't help.",
    ],
    winning: [
      'This is getting embarrassing. For you.',
      'Should I start celebrating now or in two moves?',
      "You can resign, you know. It's allowed.",
    ],
    losing: [
      "I'm not losing. I'm just giving you hope.",
      "This is part of my plan. Trust me.",
      "Okay, now you've made me angry.",
    ],
    botWins: [
      'GG EZ. No re.',
      'Sit down. Be humble.',
      'Better luck next time. You will need a lot of it.',
      "Was that your best? Don't answer.",
    ],
    botLoses: [
      'Lag. That was definitely lag.',
      "I wasn't even trying. Rematch.",
      'My cat walked on the keyboard.',
      'Fine. You win this time. THIS time.',
    ],
    draw: ['A draw? I was just about to crush you.', 'Saved by the draw. Lucky.'],
  };

  // Personality lines (mixed in with the generic ones).
  const BOT = {
    chaos: {
      start: ["I don't know what I'm doing, and neither do you!", 'Chaos mode: ON. Brain: OFF.'],
      youBlunder: ['Even I would not have played that. And I play randomly!'],
      botCaptures: ['I have no idea why I did that, but it worked!'],
      botWins: ['I won?? I WON! How??'],
      botLoses: ['Wait, we were playing chess?'],
    },
    pawnzilla: {
      start: ['RAWR! My pawns are hungry!', 'Pawnzilla smash your pieces!'],
      botCaptures: ['CHOMP! Pawnzilla eat good tonight.', 'RAWR! Tiny pawn, big bite!'],
      youBlunder: ['RAWR HA HA! Pawnzilla laughing at you!'],
      botWins: ['PAWN POWER! RAWR!'],
      botLoses: ['Pawnzilla not mad. Pawnzilla just... go cry in cave.'],
    },
    fiona: {
      start: ['I eat pieces for breakfast. Yours AND mine.', "I'm hungry. You look snackable."],
      botCaptures: ['Mmm, crunchy.', 'Delicious. Got any more?'],
      friendlyFire: ['Eating your own pieces? You stole my move!'],
      botWins: ['Delicious victory. Crunchy on the outside.'],
    },
    queenbee: {
      start: ['Bzzz. Kneel before the queen, peasant.', 'My queen does all the work. You will see.'],
      botTakesQueen: ['There can only be ONE queen, darling. Bzzz.'],
      botCaptures: ['Bzzz. Stung!'],
      youGreat: ["Ugh, you're making my crown crooked."],
      botWins: ['Bow to the queen. Bzzzz.'],
    },
    assassin: {
      start: ['Your king has a target on his back.', 'I already know how this ends.'],
      botCheck: ['I see your king. He cannot hide.', 'Run. It will not help.'],
      botWins: ['Target eliminated. Next.'],
      botLoses: ['Impossible... nobody escapes me.'],
    },
    stockfish: {
      start: ['I calculate 100 million positions per second. You calculate... lunch?', 'Beep boop. Your rating is cute.'],
      youBlunder: ['Evaluation: you are cooked.', 'My engine just laughed. Engines cannot laugh.'],
      winning: ['+9.4. I am being polite by not resigning for you.'],
      youGreat: ['Hm. That was the engine move. Are you cheating?'],
      botWins: ['Calculated. Like everything else.'],
      botLoses: ['Error 404: excuse not found.'],
    },
  };

  const TAUNTS = [
    'Is that your best? 😴', 'My grandma plays faster', 'GG EZ', 'You sure about that?', 'Prepare to cry 😈',
    'Calculated. 😎', 'Are you even trying?', 'Nice try 😂', 'Too easy', 'Skill issue',
  ];
  const NICE = ['Good luck! 🍀', 'Nice move! 👏', 'Oops 😅', 'Well played', 'GG 🤝', 'Thanks!'];

  const recent = [];
  function line(bot, ev) {
    const pool = [...(ANY[ev] || []), ...((BOT[bot] && BOT[bot][ev]) || []), ...((BOT[bot] && BOT[bot][ev]) || [])];
    if (!pool.length) return null;
    const fresh = pool.filter((l) => !recent.includes(l));
    const pick = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];
    recent.push(pick);
    if (recent.length > 14) recent.shift();
    return pick;
  }

  window.Trash = { line, TAUNTS, NICE };
})();

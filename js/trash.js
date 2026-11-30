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

  // Level "normal": friendly banter. Level "strong": savage (still no swearing).
  const MILD = {
    start: ['Good luck, have fun!', "Let's have a nice game.", 'May the best player win!'],
    youBlunder: ['Oops! Want to look at that again?', 'Hmm, I think that was a mistake.', 'Careful there!'],
    youMiss: ['You had something better there.', 'Ooh, so close to a great move.'],
    youGreat: ['Wow, nice move!', 'Okay, that was good.', 'Impressive!'],
    botCaptures: ['I will take that, thank you.', 'Got one!'],
    botTakesQueen: ['Sorry about your queen!', 'Your queen is mine now.'],
    youCapture: ['Hey, I needed that!', 'Nice capture.'],
    botCheck: ['Check! Watch your king.', 'Check!'],
    friendlyFire: ['Did you just eat your own piece?', 'Friendly fire! Bold choice.'],
    slow: ['Take your time!', 'Thinking hard, huh?'],
    undo: ['Sure, take it back.', 'Second chances are nice.'],
    winning: ['Things are looking good for me.', 'I like my position.'],
    losing: ['Uh oh, you are playing well.', 'I am in trouble here.'],
    botWins: ['Good game! Rematch?', 'That was fun. Play again?'],
    botLoses: ['Well played, you earned it!', 'You got me. Good game!'],
    draw: ['A draw. Good game!', 'Evenly matched!'],
  };
  const SAVAGE = {
    start: ['I have already written your loss in my diary.', 'Uninstall now and save yourself the pain.', 'I warmed up against a toaster. It played better than you will.'],
    youBlunder: ['That move should be illegal. Oh wait.', 'My cat walked on the board and found a better move.', 'Congratulations, you invented a new way to lose.', 'Are you playing for me now? Thanks, teammate.', 'Screenshot that. Frame it. Worst move of the year.'],
    youMiss: ['The winning move was RIGHT there. Glasses exist.', 'You walked past a win like it owed you money.', 'Even the pieces looked disappointed.'],
    youGreat: ['Okay, who is helping you?', 'Lucky. Do it again, I dare you.', 'A broken clock is right twice a day.'],
    botCaptures: ['Mine now. Cry about it.', 'Yoink. Say goodbye.', 'Another one for my collection.'],
    botTakesQueen: ['Your queen just left the chat.', 'No queen, no hope, no chance.', 'RIP queen. Gone too soon. Because of you.'],
    youCapture: ['Enjoy it. That was your last good moment.', 'I let you have that. Out of pity.'],
    botCheck: ['Check. Your king is sweating.', 'Knock knock. It is checkmate soon.'],
    friendlyFire: ['You are destroying yourself faster than I can.', 'Traitor! Even your pieces fear you now.'],
    slow: ['Are you asleep or just lost?', 'I could have played 1000 games by now.', 'Tick tock. My battery is not infinite.'],
    undo: ['Undo button addict.', 'Taking it back will not save you.', 'You can undo moves, not your skill level.'],
    winning: ['This is not a game anymore, it is a lesson.', 'Should I play with my eyes closed to be fair?'],
    losing: ['I am letting you win. For content.', 'This is fine. Totally fine.'],
    botWins: ['Too easy. Next victim please.', 'Get rekt. Rematch if you enjoy pain.', 'That was a crime scene.'],
    botLoses: ['Lag. Definitely lag.', 'I demand a rematch. Right now.', 'You cheated. I can not prove it, but you cheated.'],
    draw: ['A draw is just a loss you were lucky to escape.', 'You survived. Barely.'],
  };

  const recent = [];
  /** level: 'normal' (friendly) | 'middle' (cheeky, default) | 'strong' (savage). */
  function line(bot, ev, level) {
    level = level || 'middle';
    const own = (BOT[bot] && BOT[bot][ev]) || [];
    let pool;
    if (level === 'normal') pool = [...(MILD[ev] || [])];
    else if (level === 'strong') pool = [...(SAVAGE[ev] || []), ...(SAVAGE[ev] || []), ...(ANY[ev] || []), ...own];
    else pool = [...(ANY[ev] || []), ...own, ...own];
    if (!pool.length) pool = [...(ANY[ev] || []), ...own];
    if (!pool.length) return null;
    const fresh = pool.filter((l) => !recent.includes(l));
    const pick = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];
    recent.push(pick);
    if (recent.length > 14) recent.shift();
    return pick;
  }

  // --- Voices: every bot speaks with its own pitch / speed (Android text-to-speech or the browser's) ---
  const VOICE = {
    chaos: { pitch: 1.55, rate: 1.18 }, pawnzilla: { pitch: 0.55, rate: 0.88 }, fiona: { pitch: 1.3, rate: 1.05 },
    queenbee: { pitch: 1.25, rate: 0.95 }, assassin: { pitch: 0.62, rate: 0.82 }, stockfish: { pitch: 0.8, rate: 1.08 },
    coach: { pitch: 1.0, rate: 1.0 }, me: { pitch: 1.05, rate: 1.05 }, opp: { pitch: 0.9, rate: 1.05 },
  };
  const clean = (t) => String(t).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').replace(/\bGG\b/g, 'good game').replace(/\bLOL\b/g, 'lol').trim();
  function say(text, who) {
    const v = VOICE[who] || VOICE.opp;
    const t = clean(text);
    if (!t) return;
    try {
      if (window.AndroidBridge && window.AndroidBridge.speak) { window.AndroidBridge.speak(t, v.pitch, v.rate); return; }
    } catch (_) { /* fall through */ }
    try {
      if (!window.speechSynthesis) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(t);
      u.pitch = Math.min(2, v.pitch); u.rate = v.rate; u.lang = 'en-US';
      const en = speechSynthesis.getVoices().filter((x) => /^en/i.test(x.lang));
      if (en.length) u.voice = en[(who || '').length % en.length];
      speechSynthesis.speak(u);
    } catch (_) { /* no speech on this device */ }
  }
  function hush() { try { if (window.AndroidBridge && AndroidBridge.hush) AndroidBridge.hush(); else if (window.speechSynthesis) speechSynthesis.cancel(); } catch (_) { /* ignore */ } }

  window.Trash = { line, say, hush, TAUNTS, NICE };
})();

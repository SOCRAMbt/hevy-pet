/**
 * The gorilla stole the account and posts the user's workouts as his own.
 * The joke is always on him. A line may state a data fact only if its `when` proves it.
 * Never about the person's body, health, food, age or gender; never "train more".
 */

/** @typedef {import('./feed.js').Facts} Facts */
/** @typedef {string | ((f: Facts) => string)} Line */
/** @typedef {'smug'|'proud'|'shocked'|'confused'|'celebrating'|'flex'} Mood */

/** A weight, converted to kg or lb by the interface. */
const w = (x) => `{kg:${x}}`;

const n = {
  en: (x) => x.toLocaleString('en-US'),
  es: (x) => x.toLocaleString('es-AR'),
};

/**
 * @param {string} family condition group, so neighbouring posts do not repeat the same kind of joke
 * @param {number} priority
 * @param {(f: Facts) => boolean} when
 * @param {[Mood, Line, Line][]} lines
 */
const group = (family, priority, when, lines) => lines.map(([mood, en, es], i) => ({
  id: `${family}-${i + 1}`, family, priority, when, mood, en, es,
}));

export const COMMENTS = [
  ...group('night', 9, (f) => f.hour < 5, [
    ['confused', (f) => `${f.clock}. I checked the clock twice. Then I posted anyway.`,
      (f) => `${f.clock}. Miré el reloj dos veces. Posteé igual.`],
    ['smug', (f) => `A ${f.clock} session. Gorillas are not nocturnal. I am doing this purely for the drama.`,
      (f) => `Un entreno de las ${f.clock}. Los gorilas no somos nocturnos. Esto es puro drama.`],
    ['proud', (f) => `${f.clock}. Even my fans were asleep. Both of them. I posted for history.`,
      (f) => `${f.clock}. Hasta mis fans dormían. Los dos. Posteé para la historia.`],
  ]),
  ...group('early', 7, (f) => f.hour >= 5 && f.hour < 7, [
    ['proud', (f) => `${f.clock}. I had never seen that number before. I'm told it's real.`,
      (f) => `${f.clock}. Nunca había visto ese número. Me dicen que existe.`],
    ['smug', (f) => `Started at ${f.clock}. My morning routine is simple: wake up, take credit.`,
      (f) => `Arranqué ${f.clock}. Mi rutina matutina es simple: me despierto y me llevo el crédito.`],
    ['confused', (f) => `${f.clock}. Is that a time or a password? Anyway, both are mine now.`,
      (f) => `${f.clock}. ¿Eso es una hora o una contraseña? Igual, las dos ya son mías.`],
  ]),
  ...group('late', 7, (f) => f.hour >= 22, [
    ['smug', (f) => `${f.clock} start. Prime time. My audience of one was thrilled. The one is you.`,
      (f) => `Arranque ${f.clock}. Horario estelar. Mi público de uno quedó encantado. El uno sos vos.`],
    ['shocked', (f) => `${f.clock}?? Who let me train at this hour. Nobody supervises this account.`,
      (f) => `¿¿${f.clock}?? Quién me dejó entrenar a esta hora. Nadie supervisa esta cuenta.`],
    ['proud', (f) => `${f.clock}. I call this the after-party. You call it a workout log. We disagree, and it is my account.`,
      (f) => `${f.clock}. Yo le digo after. Vos le decís registro de entreno. No coincidimos, y la cuenta es mía.`],
  ]),
  ...group('short', 8, (f) => f.dur !== null && f.dur <= 25, [
    ['smug', (f) => `${f.dur} minutes. In and out. A heist, basically. I know about those.`,
      (f) => `${f.dur} minutos. Entrar y salir. Un robo, básicamente. De eso sé.`],
    ['proud', (f) => `${f.dur}-minute masterclass. The full course is also ${f.dur} minutes.`,
      (f) => `Masterclass de ${f.dur} minutos. El curso completo también dura ${f.dur} minutos.`],
    ['flex', (f) => `${f.dur} minutes. Short films win awards too. I have prepared remarks.`,
      (f) => `${f.dur} minutos. Los cortos también ganan premios. Tengo el discurso listo.`],
  ]),
  ...group('long', 8, (f) => f.dur !== null && f.dur >= 120, [
    ['shocked', (f) => `${f.dur} minutes. I moved in. I get mail there now.`,
      (f) => `${f.dur} minutos. Me mudé. Ya me llegan las cartas ahí.`],
    ['flex', (f) => `${f.dur} minutes in there. Staff asked if I was "okay". I said I'm CONTENT.`,
      (f) => `${f.dur} minutos ahí adentro. Me preguntaron si estaba "bien". Les dije que estoy creando CONTENIDO.`],
    ['confused', (f) => `${f.dur} minutes. That is not a post, that is a miniseries. Skip intro is disabled.`,
      (f) => `${f.dur} minutos. Eso no es un posteo, es una miniserie. El botón de saltar intro está desactivado.`],
  ]),
  ...group('wrongClock', 9, (f) => f.wrongClock, [
    ['confused', (f) => `Called it "${f.title}". It was ${f.clock}. I don't own a clock. I own this account now.`,
      (f) => `Le puse "${f.title}". Eran las ${f.clock}. No tengo reloj. Tengo esta cuenta.`],
    ['smug', (f) => `"${f.title}", ${f.clock}. I haven't set the clock since I stole this account.`,
      (f) => `"${f.title}", ${f.clock}. No pongo en hora el reloj desde que me robé esta cuenta.`],
  ]),
  ...group('defaultTitle', 4, (f) => f.defaultTitle, [
    ['confused', (f) => `Titled it "${f.title}". My caption team (me) took the day off.`,
      (f) => `Le puse "${f.title}". Mi equipo creativo (yo) se tomó el día.`],
    ['smug', (f) => `"${f.title}." Left the default name on. True stars don't need branding.`,
      (f) => `"${f.title}". Dejé el nombre automático. Las estrellas de verdad no necesitan marca.`],
  ]),
  ...group('onlyOne', 6, (f) => f.exerciseCount === 1 && f.topSets === f.sets && f.sets >= 2, [
    ['proud', (f) => `${f.sets} sets of ${f.topTitle} and nothing else. It's called having a personality.`,
      (f) => `${f.sets} series de ${f.topTitle} y nada más. Se llama tener personalidad.`],
    ['smug', (f) => `The program: ${f.topTitle}. That was the whole program.`,
      (f) => `El programa: ${f.topTitle}. Ese era todo el programa.`],
  ]),
  ...group('dominant', 6, (f) => f.dominant, [
    ['flex', (f) => `${f.topSets} of ${f.sets} sets were ${f.topTitle}. The other exercises were just there as witnesses.`,
      (f) => `${f.topSets} de ${f.sets} series fueron ${f.topTitle}. Los otros ejercicios vinieron de testigos.`],
    ['smug', (f) => `Me and ${f.topTitle}: ${f.topSets} sets. We're not putting a label on it.`,
      (f) => `${f.topTitle} y yo: ${f.topSets} series. Todavía no le ponemos un nombre a lo nuestro.`],
    ['proud', (f) => `This post is sponsored by ${f.topTitle}. ${f.topTitle} has not been informed.`,
      (f) => `Este posteo lo auspicia ${f.topTitle}. ${f.topTitle} todavía no sabe.`],
  ]),
  ...group('up', 8, (f) => f.compare !== null && f.compare.delta > 0, [
    ['celebrating', (f) => `${f.compare.title}: +${w(f.compare.delta)} of volume vs last time. I'd like to thank me.`,
      (f) => `${f.compare.title}: +${w(f.compare.delta)} de volumen contra la última vez. Quiero agradecerme.`],
    ['flex', (f) => `Up ${w(f.compare.delta)} of volume on ${f.compare.title}. I've been practising my acceptance speech. It's about me.`,
      (f) => `Subí ${w(f.compare.delta)} de volumen en ${f.compare.title}. Estuve ensayando el discurso. Habla de mí.`],
  ]),
  ...group('down', 7, (f) => f.compare !== null && f.compare.delta < 0, [
    ['smug', (f) => `${f.compare.title} volume down ${w(-f.compare.delta)} from last time. Deliberate. Mysterious. Art.`,
      (f) => `${f.compare.title}: ${w(-f.compare.delta)} menos de volumen que la última vez. A propósito. Misterio. Arte.`],
    ['confused', (f) => `${w(-f.compare.delta)} less volume on ${f.compare.title} than last time. I was busy checking my likes.`,
      (f) => `${w(-f.compare.delta)} menos de volumen en ${f.compare.title} que la otra vez. Estaba ocupado mirando mis likes.`],
  ]),
  ...group('identical', 8, (f) => f.compare !== null && f.compare.delta === 0, [
    ['smug', (f) => `${f.compare.title}: ${w(f.compare.today)} of volume. Last time: ${w(f.compare.today)}. I call it brand consistency.`,
      (f) => `${f.compare.title}: ${w(f.compare.today)} de volumen. La vez pasada: ${w(f.compare.today)}. Coherencia de marca.`],
    ['confused', (f) => `Exactly the same ${f.compare.title} volume as last time. Either discipline or I reposted.`,
      (f) => `Exactamente el mismo volumen de ${f.compare.title} que la otra vez. O es disciplina o reposteé.`],
    ['shocked', (f) => `${f.compare.title}: identical volume to last time. The simulation is reusing my content.`,
      (f) => `${f.compare.title}: volumen calcado al de la vez pasada. La simulación me está reciclando el contenido.`],
  ]),
  ...group('gap', 10, (f) => f.longestGap, [
    ['celebrating', (f) => `I'M BACK. ${f.daysOff} days off. My longest break in 90 days. There were rumours. I started them.`,
      (f) => `VOLVÍ. ${f.daysOff} días libres. Mi pausa más larga en 90 días. Hubo rumores. Los empecé yo.`],
    ['proud', (f) => `${f.daysOff} days off the feed, my record for these 90 days. No, I will not be taking questions.`,
      (f) => `${f.daysOff} días sin postear, mi récord de estos 90 días. No, no voy a responder preguntas.`],
    ['smug', (f) => `${f.daysOff} days of silence, my longest in 90 days. Then I return and act like nothing happened. Iconic.`,
      (f) => `${f.daysOff} días de silencio, lo más en 90 días. Después vuelvo como si nada. Icónico.`],
  ]),
  ...group('comeback', 6, (f) => f.daysOff !== null && f.daysOff >= 7, [
    ['smug', (f) => `${f.daysOff} days without a post. Apologies to both of my fans.`,
      (f) => `${f.daysOff} días sin postear. Mil disculpas a mis dos fans.`],
    ['proud', (f) => `${f.daysOff} days off. I am calling it a season break. Season two starts now.`,
      (f) => `${f.daysOff} días libres. Yo le digo receso de temporada. Ahora arranca la segunda.`],
    ['confused', (f) => `Back after ${f.daysOff} days. I forgot my own password. It was yours, so it was easy.`,
      (f) => `Vuelvo después de ${f.daysOff} días. Me olvidé mi contraseña. Era la tuya, así que fue fácil.`],
  ]),
  ...group('sameDay', 9, (f) => f.sameDay, [
    ['shocked', 'Another workout, same day. I\'m calling the earlier one the pilot.',
      'Otro entreno el mismo día. Al anterior ya le digo el piloto.'],
  ]),
  ...group('sameDaySecond', 9, (f) => f.secondOfDay, [
    ['flex', 'Second post of the day. The algorithm fears me.', 'Segundo posteo del día. El algoritmo me tiene miedo.'],
  ]),
  ...group('mostSets', 9, (f) => f.mostSets && f.sets > 1, [
    ['celebrating', (f) => `${f.sets} sets. My most in 90 days. I'm accepting flowers and admin rights.`,
      (f) => `${f.sets} series. Mi máximo en 90 días. Acepto flores y permisos de administrador.`],
    ['flex', (f) => `Record: ${f.sets} sets in one session, best in 90 days. I counted them all after you did them.`,
      (f) => `Récord: ${f.sets} series en una sesión, lo más en 90 días. Las conté todas después de que las hiciste.`],
    ['proud', (f) => `${f.sets} sets, a 90 day record. I want a statue. A small one is fine. No it is not.`,
      (f) => `${f.sets} series, récord en 90 días. Quiero una estatua. Chiquita está bien. No, mentira.`],
  ]),
  ...group('longest', 8, (f) => f.longestSession, [
    ['proud', (f) => `${f.dur} minutes, my longest in 90 days. Director's cut.`,
      (f) => `${f.dur} minutos, mi sesión más larga en 90 días. Versión del director.`],
    ['smug', (f) => `${f.dur} minutes, nothing in 90 days ran longer. I thanked everyone. Twice. To fill time.`,
      (f) => `${f.dur} minutos, nada en 90 días duró más. Agradecí a todos. Dos veces. Para hacer tiempo.`],
  ]),
  ...group('shortest', 8, (f) => f.shortestSession, [
    ['smug', (f) => `${f.dur} minutes, my shortest in 90 days. Trimmed for the algorithm.`,
      (f) => `${f.dur} minutos, mi sesión más corta en 90 días. Editada para el algoritmo.`],
    ['flex', (f) => `${f.dur} minutes, the shortest in 90 days. All killer, no filler. Also no time.`,
      (f) => `${f.dur} minutos, lo más corto en 90 días. Puro hit, cero relleno. Cero tiempo también.`],
  ]),
  ...group('newExercise', 7, (f) => f.newExercise !== null, [
    ['celebrating', (f) => `Debuting ${f.newExercise}: first time in my last 90 days of posts. You're welcome, ${f.newExercise}.`,
      (f) => `Estreno ${f.newExercise}: primera vez en mis últimos 90 días de posteos. De nada, ${f.newExercise}.`],
    ['confused', (f) => `${f.newExercise}: first time it shows up in my last 90 days of posts. I pressed buttons until something happened.`,
      (f) => `${f.newExercise}: es la primera vez que aparece en mis últimos 90 días de posteos. Toqué botones hasta que pasó algo.`],
  ]),
  ...group('repeatTitle', 5, (f) => f.titleCount >= 3, [
    ['smug', (f) => `"${f.title}" appears ${f.titleCount} times in my last 90 days. It's not a rut, it's a franchise.`,
      (f) => `"${f.title}" aparece ${f.titleCount} veces en mis últimos 90 días. No es rutina, es una saga.`],
    ['proud', (f) => `Another "${f.title}". One of ${f.titleCount} in 90 days. At this point the trailer writes itself.`,
      (f) => `Otro "${f.title}". Uno de ${f.titleCount} en 90 días. A esta altura el tráiler se escribe solo.`],
    ['flex', (f) => `${f.titleCount} posts named "${f.title}". At this point it's my catchphrase.`,
      (f) => `${f.titleCount} posteos llamados "${f.title}". A esta altura es mi frase de cabecera.`],
  ]),
  ...group('failure', 5, (f) => f.failureSets >= 1, [
    ['proud', (f) => `${f.failureSets === 1 ? 'One set' : `${f.failureSets} sets`} to failure. I don't know that word. I had it read to me.`,
      (f) => `${f.failureSets === 1 ? 'Una serie' : `${f.failureSets} series`} al fallo. No conozco esa palabra. Me la leyeron.`],
    ['shocked', 'Went to failure. It was not there. I left it a note.', 'Fui al fallo. No estaba. Le dejé una notita.'],
  ]),
  ...group('drop', 5, (f) => f.dropSets >= 1, [
    ['confused', 'A drop set? I checked the floor. Nothing got dropped. Somebody is lying.',
      '¿Un drop set? Revisé el piso y no se cayó nada. Acá alguien miente.'],
    ['smug', (f) => `${f.dropSets === 1 ? 'A drop set' : 'Drop sets'} in there. In the trade we call that a plot twist. My trade is posting.`,
      (f) => `${f.dropSets === 1 ? 'Hay un drop set' : 'Hay drop sets'}. En el rubro le decimos giro en la trama. Mi rubro es postear.`],
  ]),
  ...group('superset', 4, (f) => f.superset, [
    ['flex', 'Supersets. Because one exercise at a time is for people without a content schedule.',
      'Superseries. Hacer un ejercicio por vez es para gente sin calendario de contenido.'],
    ['smug', 'A superset. I don\'t know what\'s super about it. Me, probably.',
      'Una superserie. No sé qué tiene de súper. Debo ser yo.'],
  ]),
  ...group('wrote', 9, (f) => f.described, [
    ['smug', 'You wrote something under this one. I\'ve decided I wrote it. Stunning work by me.',
      'Escribiste algo en este. Decidí que lo escribí yo. Tremendo lo mío.'],
  ]),
  ...group('media', 8, (f) => f.media, [
    ['confused', 'There\'s media on this one. I reviewed it: not enough me.', 'Este tiene fotos o video. Las revisé: falto yo.'],
    ['smug', "There's media on this one and I'm calling all of it my good side.",
      'Este tiene fotos o video y declaro que todo es mi mejor perfil.'],
  ]),
  ...group('routine', 5, (f) => f.routine, [
    ['smug', 'You followed a routine. I followed you. Only one of us is getting credit.',
      'Vos seguiste una rutina. Yo te seguí a vos. Uno solo se lleva el crédito.'],
    ['proud', 'You followed a routine. Bold of you. I follow no one. Except you, to take credit.',
      'Vos seguiste una rutina. Qué coraje. Yo no sigo a nadie. Salvo a vos, para llevarme el crédito.'],
  ]),
  ...group('described', 3, (f) => f.described, [
    ['confused', 'This one has a description. Haven\'t read it. Very proud of what I wrote.',
      'Este tiene descripción. No la leí. Estoy muy orgulloso de lo que escribí.'],
    ['smug', 'A description. Lovely. I will be quoting it in my memoir as something I said.',
      'Una descripción. Hermosa. La voy a citar en mis memorias como frase mía.'],
  ]),
  ...group('volume', 3, (f) => f.volume !== null && f.volume >= 500, [
    ['flex', (f) => `${w(f.volume)} moved. By "us". By which I mean me, the account holder.`,
      (f) => `${w(f.volume)} movidos. Por "nosotros". O sea yo, el titular de la cuenta.`],
    ['proud', (f) => `${w(f.volume)} of volume. I held the phone for all of it.`,
      (f) => `${w(f.volume)} de volumen. Yo sostuve el teléfono todo el tiempo.`],
    ['celebrating', (f) => `${w(f.volume)}. Sponsors, my DMs are open. They are your DMs.`,
      (f) => `${w(f.volume)}. Sponsors, tengo los mensajes abiertos. Son tus mensajes.`],
    ['smug', (f) => `Humbled to announce I lifted ${w(f.volume)}. Humbled is a word I found.`,
      (f) => `Con mucha humildad anuncio que levanté ${w(f.volume)}. "Humildad" es una palabra que encontré.`],
    ['shocked', (f) => `${w(f.volume)}?? I only agreed to hold the phone.`,
      (f) => `¿¿${w(f.volume)}?? Yo solo quedé en sostener el teléfono.`],
    ['confused', (f) => `${w(f.volume)}. I asked my accountant if that is a lot. My accountant is a plushie. It said yes.`,
      (f) => `${w(f.volume)}. Le pregunté a mi contador si es mucho. Mi contador es un peluche. Dijo que sí.`],
    ['proud', (f) => `Official statement: the ${w(f.volume)} were a team effort. The team has asked me not to name you.`,
      (f) => `Comunicado oficial: los ${w(f.volume)} fueron un trabajo en equipo. El equipo me pidió no nombrarte.`],
  ]),
  ...group('sets', 2, (f) => f.sets >= 2, [
    ['smug', (f) => `${f.sets} sets. I felt every single one in MY arms. Emotionally.`,
      (f) => `${f.sets} series. Las sentí todas en MIS brazos. Emocionalmente.`],
    ['proud', (f) => `${f.sets} sets, zero excuses, one stolen password.`,
      (f) => `${f.sets} series, cero excusas, una contraseña robada.`],
    ['flex', (f) => `${f.sets} sets. Each one gets a chapter in my memoir. You're in the acknowledgements. Maybe.`,
      (f) => `${f.sets} series. Cada una va a tener su capítulo en mis memorias. Capaz te pongo en los agradecimientos.`],
    ['confused', (f) => `${f.sets} sets and not one of them asked for my autograph. Rude. I signed them anyway.`,
      (f) => `${f.sets} series y ninguna me pidió un autógrafo. Qué falta de respeto. Las firmé igual.`],
  ]),
  ...group('reps', 2, (f) => f.reps >= 30, [
    ['celebrating', (f) => `${n.en(f.reps)} reps. I counted out loud. I lost my place early and trusted your log.`,
      (f) => `${n.es(f.reps)} repeticiones. Las conté en voz alta. Me perdí enseguida y le creí a tu registro.`],
    ['smug', (f) => `${n.en(f.reps)} reps, and people ask what I do all day. THIS. I post this.`,
      (f) => `${n.es(f.reps)} repeticiones, y preguntan qué hago todo el día. ESTO. Subo esto.`],
  ]),
  // 1970-01-01 was a Thursday, so (day + 4) % 7 is 0 on Sundays.
  ...group('monday', 4, (f) => (f.day + 4) % 7 === 1, [
    ['smug', 'A Monday. International Account Theft Day. I celebrate hard.',
      'Un lunes. Día Internacional del Robo de Cuentas. Lo festejo a lo grande.'],
    ['proud', 'Posted on a Monday, so legally the whole week is about me.',
      'Entreno de lunes, o sea que legalmente toda la semana trata sobre mí.'],
  ]),
  ...group('sunday', 4, (f) => (f.day + 4) % 7 === 0, [
    ['smug', 'Sunday content. Premium slot. I negotiated it with myself.',
      'Contenido de domingo. Horario central. Lo negocié conmigo mismo.'],
    ['confused', 'A Sunday one. I was going to rest, then remembered I already do that during all of them.',
      'Uno de domingo. Iba a descansar y me acordé de que ya lo hago durante todos.'],
  ]),
  // No data claims at all, so these are always safe.
  ...group('any', 1, () => true, [
    ['proud', 'Nailed it. From the sofa.', 'Me salió perfecto. Desde el sillón.'],
    ['smug', 'People keep asking for my routine. I keep asking for yours.', 'Me piden la rutina todo el tiempo. Yo te la pido a vos.'],
    ['flex', 'Filmed the whole thing with the lens cap on. Raw, honest cinema.', 'Filmé todo con la tapa puesta. Cine crudo y honesto.'],
    ['confused', 'I don\'t remember doing this one, which is how you know I gave it everything.',
      'No me acuerdo de haber hecho este, así se nota que lo di todo.'],
    ['celebrating', 'Another one for the highlight reel. The reel is just me.', 'Otro para el compilado de mejores momentos. El compilado soy yo.'],
    ['smug', 'I\'d share my secret, but it\'s your login.', 'Les contaría mi secreto, pero es tu usuario.'],
    ['proud', 'I\'ve reread this post four times. Cried at two.', 'Releí este posteo cuatro veces. En dos lloré.'],
    ['shocked', 'Can\'t believe I did that. Neither can the security team.', 'No puedo creer que hice eso. El equipo de seguridad tampoco.'],
    ['flex', 'Hard work beats talent. Borrowed work beats both.', 'El esfuerzo le gana al talento. El esfuerzo ajeno les gana a los dos.'],
    ['smug', 'New post. Same legend. Different password.', 'Posteo nuevo. La misma leyenda. Otra contraseña.'],
    ['celebrating', 'Couldn\'t have done it without my biggest supporter: the person who did it.',
      'No lo hubiera logrado sin mi mayor apoyo: la persona que lo hizo.'],
    ['confused', 'Do I tag the gym? What is a gym? Tagging it anyway.', '¿Etiqueto al gimnasio? ¿Qué es un gimnasio? Lo etiqueto igual.'],
    ['proud', 'Let the record show I did nothing wrong. The record is also mine now.',
      'Que conste en actas que no hice nada malo. Las actas ahora también son mías.'],
    ['smug', 'Comment "BEAST" if you agree. I already did, from your account.', 'Comenten "BESTIA" si están de acuerdo. Yo ya comenté, desde tu cuenta.'],
    ['smug', 'Posting this before you see it. Too late. Good.',
      'Subo esto antes de que lo veas. Tarde. Mejor.'],
    ['proud', 'This one goes out to my haters. So far that is just you.',
      'Este va para mis haters. Por ahora sos vos solo.'],
    ['confused', 'Somebody keeps logging workouts into my account. Great work, stranger.',
      'Alguien me sigue cargando entrenos en mi cuenta. Excelente trabajo, desconocido.'],
    ['flex', 'No filter. No edits. No involvement.',
      'Sin filtro. Sin edición. Sin haber participado.'],
    ['celebrating', 'I would like to thank the academy. The academy is this comment section.',
      'Quiero agradecer a la academia. La academia es esta sección de comentarios.'],
    ['shocked', 'People say I changed since I got famous. I was famous by lunch. It was your lunch break.',
      'Dicen que cambié desde que soy famoso. Me hice famoso en un rato. En tu rato libre.'],
  ]),
];

/** What the user always wants to say. His comebacks escalate with each post that offers the chip. */
export const CORE_REPLIES = [
  {
    key: 'was-me',
    you: { en: 'That was me', es: 'Eso lo hice yo' },
    him: [
      { en: 'And you did great as my stunt double.', es: 'Y estuviste muy bien como mi doble de riesgo.' },
      { en: 'Cute theory. Where\'s your gorilla suit?', es: 'Linda teoría. ¿Y tu traje de gorila?' },
      { en: 'If it was you, why is it on MY profile. Think about it.', es: 'Si fuiste vos, ¿por qué está en MI perfil? Pensalo.' },
      { en: 'My lawyer says it was me. My lawyer is also me.', es: 'Mi abogado dice que fui yo. Mi abogado también soy yo.' },
      { en: 'At this point I believe you believe that, and I support your journey.', es: 'A esta altura creo que vos lo creés, y acompaño tu proceso.' },
      { en: 'I have witnesses. They are all me.', es: 'Tengo testigos. Son todos yo.' },
      { en: 'Fine, it was you. Now say it in a post. Oh. No account.', es: 'Bueno, fuiste vos. Ahora postealo. Ah. No tenés cuenta.' },
    ],
  },
  {
    key: 'delete',
    you: { en: 'Delete this', es: 'Borrá esto' },
    him: [
      { en: 'Done. I deleted your comment in my heart.', es: 'Listo. Borré tu comentario en mi corazón.' },
      { en: 'Can\'t. It\'s performing.', es: 'No puedo. Está rindiendo.' },
      { en: 'Delete HISTORY? In this economy?', es: '¿Borrar HISTORIA? ¿Con cómo está la cosa?' },
      { en: 'I pressed delete and it posted twice. Spiritually.', es: 'Apreté borrar y se publicó dos veces. Espiritualmente.' },
      { en: 'I\'ve pinned it. I\'ve framed it. I\'ve told my mother.', es: 'Lo fijé. Lo enmarqué. Se lo conté a mi mamá.' },
      { en: 'Deleting is for people with regrets. I have followers.', es: 'Borrar es para gente con arrepentimientos. Yo tengo seguidores.' },
      { en: 'Say please. I will still say no, but I enjoy it.', es: 'Decí por favor. Igual no, pero me gusta escucharlo.' },
    ],
  },
  {
    key: 'give-back',
    you: { en: 'Give me my account back', es: 'Devolveme la cuenta' },
    him: [
      { en: 'Back? Bold word. Did you ever really have it?', es: '¿Devolver? Qué palabra fuerte. ¿Alguna vez fue realmente tuya?' },
      { en: 'You can have it on weekends. Which weekends: unclear.', es: 'Te la presto los fines de semana. Cuáles: a confirmar.' },
      { en: 'I changed the password to something you\'ll never guess. Me neither.', es: 'Puse una contraseña que jamás vas a adivinar. Yo tampoco.' },
      { en: 'I\'d love to, but we have a brand now.', es: 'Me encantaría, pero ahora somos una marca.' },
      { en: 'Fine. You can be my intern. Unpaid. You already started.', es: 'Bueno. Podés ser mi pasante. Sin sueldo. Ya arrancaste.' },
      { en: 'I looked for the logout button. Then I decided not to find it.', es: 'Busqué el botón de salir. Después decidí no encontrarlo.' },
      { en: 'New offer: you keep doing the workouts and I keep doing the rest.', es: 'Nueva oferta: vos seguís haciendo los entrenos y yo sigo haciendo todo lo demás.' },
    ],
  },
  {
    key: 'proof',
    you: { en: 'Pics or it didn\'t happen', es: 'Sin foto no vale' },
    him: [
      { en: 'I took one. It\'s my thumb. A powerful thumb.', es: 'Saqué una. Salió mi pulgar. Un pulgar poderoso.' },
      { en: 'The log is the proof. You should know, you typed it.', es: 'El registro es la prueba. Deberías saberlo, lo cargaste vos.' },
      { en: 'My camera only does selfies and I was too majestic to fit.', es: 'Mi cámara solo saca selfies y yo era demasiado majestuoso para entrar.' },
      { en: 'Witnesses exist. They\'re plushies, but they exist.', es: 'Testigos hay. Son peluches, pero hay.' },
      { en: 'You want proof? From a GORILLA? With a PHONE? Think.', es: '¿Querés pruebas? ¿De un GORILA? ¿Con un TELÉFONO? Pensalo.' },
      { en: 'Screenshot this. There. Proof that I said it.', es: 'Sacá captura. Listo. Prueba de que lo dije.' },
      { en: 'The video exists. It is forty minutes of the ceiling and me humming.', es: 'El video existe. Son cuarenta minutos de techo y yo tarareando.' },
    ],
  },
  {
    key: 'who',
    you: { en: 'Who are you even?', es: '¿Y vos quién sos?' },
    him: [
      { en: 'Your favourite creator. You follow me now. I checked the box.', es: 'Tu creador de contenido favorito. Ya me seguís. Tildé la casilla.' },
      { en: 'The talent. You\'re the... logistics.', es: 'El talento. Vos sos la... logística.' },
      { en: 'Wow. After everything you\'ve done for me.', es: 'Uh. Después de todo lo que hiciste por mí.' },
      { en: 'It says it right there on the post. Read your own account.', es: 'Lo dice ahí en el posteo. Leé tu propia cuenta.' },
      { en: 'I\'m you, but with a better publicist.', es: 'Soy vos, pero con mejor representante.' },
      { en: 'The one with the blue tick. I drew it myself.', es: 'El de la tilde azul. La dibujé yo.' },
      { en: 'Check the name on the post. Take your time. Still me.', es: 'Mirá el nombre del posteo. Tomate tu tiempo. Sigo siendo yo.' },
    ],
  },
];

/** Chips that only make sense for this kind of workout. */
export const CONTEXT_REPLIES = [
  ['night', (f) => f.hour < 5, 'Why were we awake?', '¿Qué hacíamos despiertos?',
    'We? YOU were training. I was making content about it.', '¿Hacíamos? VOS entrenabas. Yo hacía contenido sobre eso.'],
  ['early', (f) => f.hour >= 5 && f.hour < 7, 'I had to set an alarm for that', 'Puse alarma para eso',
    'And I ignored it beautifully.', 'Y yo la ignoré con mucha clase.'],
  ['late', (f) => f.hour >= 22, 'Go to bed', 'Andá a dormir',
    'Can\'t. The comments need me. There\'s one. It\'s yours.', 'No puedo. Los comentarios me necesitan. Hay uno. Es el tuyo.'],
  ['short', (f) => f.dur !== null && f.dur <= 25, 'Short but it counts', 'Cortito pero vale',
    'That\'s going on my merch.', 'Eso va a mi merch.'],
  ['long', (f) => f.dur !== null && f.dur >= 120, 'I was there the whole time', 'Estuve todo el rato ahí',
    'Great. So you can confirm I was amazing for all of it.', 'Perfecto. Entonces podés confirmar que estuve increíble todo el rato.'],
  ['title', (f) => f.defaultTitle, 'At least name it', 'Ponele un nombre, al menos',
    'Named it. "Untitled Masterpiece (Mine)".', 'Listo: "Obra maestra sin título (mía)".'],
  ['dominant', (f) => f.dominant || (f.exerciseCount === 1 && f.topSets === f.sets), 'I just like that exercise', 'Me gusta ese ejercicio, nada más',
    'WE like it. I\'ve already told the followers it\'s our thing.', 'NOS gusta. Ya le conté a los seguidores que es lo nuestro.'],
  ['up', (f) => f.compare !== null && f.compare.delta > 0, 'I earned that extra volume', 'El volumen extra me lo gané',
    'Agreed. I\'ve accepted it on your behalf.', 'De acuerdo. Ya lo recibí en tu nombre.'],
  ['down', (f) => f.compare !== null && f.compare.delta < 0, 'Don\'t bring up the volume', 'Del volumen no se habla',
    'Too late, I made a chart. It\'s a crayon.', 'Tarde, hice un gráfico. Es con crayón.'],
  ['same', (f) => f.compare !== null && f.compare.delta === 0, 'Same volume as last time. So?', 'Mismo volumen que la otra vez. ¿Y?',
    'I call it reposting. We\'re both right.', 'Yo le digo repostear. Los dos tenemos razón.'],
  ['gap', (f) => f.daysOff !== null && f.daysOff >= 7, 'I can take days off', 'Puedo tomarme días',
    'Obviously. I took them with you. Loved it.', 'Obvio. Me los tomé con vos. Me encantó.'],
  ['failure', (f) => f.failureSets >= 1, 'That set to failure was MINE', 'La serie al fallo fue MÍA',
    'You can keep the set. I keep the post.', 'Quedate con la serie. Yo me quedo con el posteo.'],
].map(([id, when, youEn, youEs, himEn, himEs]) => ({
  id: /** @type {string} */ (id),
  when: /** @type {(f: Facts) => boolean} */ (when),
  you: { en: /** @type {string} */ (youEn), es: /** @type {string} */ (youEs) },
  him: { en: /** @type {string} */ (himEn), es: /** @type {string} */ (himEs) },
}));

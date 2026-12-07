/**
 * Nexus Personal OS — Módulo 2: Laboratorio de Inglés (Chat Bilingüe + Fábrica Anki)
 * - Chat conversacional bilingüe (usuario en español -> tutor en inglés natural)
 * - Panel lateral de traducción simultánea, vocabulario clave y diccionario interactivo
 * - Motor dual: Google Gemini API (key local en navegador) + Modo Offline con escenarios
 * - Text-to-Speech nativo (1.0x y 0.75x)
 * - Fábrica de tarjetas Anki (.CSV) con extractor de texto largo
 */
(function (global) {
  'use strict';

  const Nexus = (global.Nexus = global.Nexus || {});
  Nexus.Modules = Nexus.Modules || {};

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // =========================================================================
  // Offline Scenarios & Built-in Intermediate Dictionary
  // =========================================================================

  const SCENARIOS = {
    daily: {
      label: 'Conversación diaria',
      greetingEn: "Hey there! How's your day going so far? Tell me what you're up to today.",
      greetingEs: '¡Hola! ¿Cómo va tu día hasta ahora? Cuéntame qué estás haciendo hoy.',
      starters: [
        'Hoy estuve estudiando mucho y tomando café.',
        'Quiero mejorar mi fluidez para hablar más natural.',
        '¿Qué planes tienes para el fin de semana?'
      ],
      turns: [
        {
          keywords: ['estudi', 'trabaj', 'proyect', 'tarea', 'código', 'program'],
          userEn: 'I spent today studying and working on some projects.',
          botEn: "Nice! Staying consistent pays off. What kind of project are you focusing on right now? Feel free to break it down!",
          botEs: '¡Qué bien! Ser constante vale la pena. ¿En qué tipo de proyecto te estás enfocando ahora? ¡Cuéntame los detalles!',
          correction: 'Tip: En inglés, "pay off" significa valer la pena tras un esfuerzo.',
          vocab: [
            { term: 'stay consistent', translation: 'mantener la constancia', example: 'Staying consistent is the key to fluency.', note: 'Expresión muy natural' },
            { term: 'pay off', translation: 'valer la pena / dar frutos', example: 'All your hard work will pay off.', note: 'Phrasal verb' },
            { term: 'break it down', translation: 'desglosarlo / explicarlo por partes', example: 'Let me break it down for you.', note: 'Phrasal verb' }
          ]
        },
        {
          keywords: ['fluidez', 'inglés', 'hablar', 'mejorar', 'aprender', 'pronunci'],
          userEn: 'I want to improve my fluency so I can speak more naturally.',
          botEn: "That's a great goal! The trick is to get the hang of common phrases instead of translating word by word. What topic feels hardest for you?",
          botEs: '¡Es una gran meta! El truco es agarrarle el truco a frases comunes en lugar de traducir palabra por palabra. ¿Qué tema se te hace más difícil?',
          correction: 'Tip: Evita traducir literal "get the hang of" = agarrarle el truco a algo.',
          vocab: [
            { term: 'get the hang of', translation: 'agarrarle el truco a', example: "You'll get the hang of it soon.", note: 'Modismo intermedio' },
            { term: 'word by word', translation: 'palabra por palabra', example: "Don't translate word by word.", note: 'Colocación común' }
          ]
        },
        {
          keywords: ['fin de semana', 'planes', 'salir', 'película', 'descans', 'gym', 'entren'],
          userEn: 'I plan to work out and relax a bit this weekend.',
          botEn: "Sounds like a solid plan! Recharge your batteries and maybe catch up on a good show. Do you usually work out in the morning?",
          botEs: '¡Suena como un plan excelente! Recarga baterías y tal vez ponte al día con una buena serie. ¿Normalmente entrenas en la mañana?',
          correction: 'Tip: "Work out" (hacer ejercicio) vs "work" (trabajar).',
          vocab: [
            { term: 'recharge your batteries', translation: 'recargar energías', example: 'I need the weekend to recharge my batteries.', note: 'Modismo' },
            { term: 'catch up on', translation: 'ponerse al día con', example: 'I want to catch up on some sleep.', note: 'Phrasal verb' }
          ]
        }
      ],
      fallback: {
        botEn: "Got it! That makes a lot of sense. Could you elaborate a little more on that? I'd love to hear your take.",
        botEs: '¡Entendido! Eso tiene mucho sentido. ¿Podrías profundizar un poco más en eso? Me encantaría escuchar tu punto de vista.',
        correction: 'Modo Offline: Escribe usando palabras clave o prueba la API de Gemini para respuestas libres.',
        vocab: [
          { term: 'make sense', translation: 'tener sentido', example: 'That makes total sense to me.', note: 'Colocación clave' },
          { term: 'elaborate on', translation: 'profundizar / detallar', example: 'Could you elaborate on that point?', note: 'Verbo formal/natural' },
          { term: 'your take', translation: 'tu opinión / perspectiva', example: "What's your take on this?", note: 'Inglés conversacional' }
        ]
      }
    },
    interview: {
      label: 'Entrevista de trabajo',
      greetingEn: "Welcome! Thanks for joining today. To kick things off, could you tell me a bit about yourself and your background?",
      greetingEs: '¡Bienvenido! Gracias por acompañarnos hoy. Para empezar, ¿podrías contarme un poco sobre ti y tu experiencia?',
      starters: [
        'Tengo experiencia desarrollando aplicaciones web y resolviendo problemas.',
        'Me gusta trabajar en equipo y aprender tecnologías nuevas.',
        'Mi mayor fortaleza es la organización y el aprendizaje rápido.'
      ],
      turns: [
        {
          keywords: ['experienc', 'desarroll', 'problem', 'web', 'trabaj', 'proyecto'],
          userEn: 'I have experience building web apps and solving complex problems.',
          botEn: "Impressive! Employers love hands-on experience. Can you walk me through a challenging problem you solved recently?",
          botEs: '¡Impresionante! Las empresas valoran la experiencia práctica. ¿Puedes explicarme paso a paso un problema difícil que resolviste hace poco?',
          correction: 'Tip: "Walk me through..." es la frase estándar en entrevistas para pedir una explicación paso a paso.',
          vocab: [
            { term: 'hands-on experience', translation: 'experiencia práctica', example: 'I have hands-on experience with JavaScript.', note: 'Vocabulario laboral' },
            { term: 'walk me through', translation: 'explícame paso a paso', example: 'Walk me through your workflow.', note: 'Frase de entrevista' }
          ]
        },
        {
          keywords: ['equipo', 'fortaleza', 'rápido', 'aprender', 'organiz'],
          userEn: 'My biggest strength is being organized and a fast learner.',
          botEn: "Those are great qualities. When things get hectic, how do you prioritize your tasks to meet tight deadlines?",
          botEs: 'Son grandes cualidades. Cuando las cosas se ponen intensas, ¿cómo priorizas tus tareas para cumplir con fechas límite ajustadas?',
          correction: 'Tip: "Meet a deadline" = cumplir con una fecha límite (no uses "complete a deadline").',
          vocab: [
            { term: 'tight deadline', translation: 'fecha límite ajustada', example: 'We worked under a tight deadline.', note: 'Colocación de negocios' },
            { term: 'kick things off', translation: 'dar inicio / arrancar', example: "Let's kick things off with introductions.", note: 'Phrasal verb' }
          ]
        }
      ],
      fallback: {
        botEn: "That's a strong point. How would you say that helped your previous team or project succeed?",
        botEs: 'Ese es un punto sólido. ¿Cómo dirías que eso ayudó a que tu equipo o proyecto anterior tuviera éxito?',
        correction: 'Tip: En entrevistas, conecta siempre tus habilidades con un resultado concreto.',
        vocab: [
          { term: 'strong point', translation: 'punto fuerte / buen argumento', example: "You've raised a very strong point.", note: 'Expresión útil' }
        ]
      }
    },
    travel: {
      label: 'Viajes y aeropuerto',
      greetingEn: "Hi! Welcome to the check-in counter. Where are you flying to today, and do you have any bags to check?",
      greetingEs: '¡Hola! Bienvenido al mostrador de registro. ¿A dónde vuelas hoy y tienes maletas para documentar?',
      starters: [
        'Viajo a Londres y solo llevo equipaje de mano.',
        '¿Dónde está la puerta de embarque y a qué hora sale el vuelo?',
        'Quisiera un asiento junto a la ventana si es posible.'
      ],
      turns: [
        {
          keywords: ['equipaje', 'maleta', 'mano', 'londres', 'viaj', 'ventana', 'asiento'],
          userEn: "I'm traveling light with just a carry-on, and I'd love a window seat if available.",
          botEn: "Sure thing! Let me check... You're in luck, seat 14A is open. Your flight boards at gate B7 in about 45 minutes.",
          botEs: '¡Claro que sí! Déjame revisar... Estás de suerte, el asiento 14A está libre. Tu vuelo aborda en la puerta B7 en unos 45 minutos.',
          correction: 'Tip: "Carry-on" es equipaje de mano; "checked bag" es maleta documentada.',
          vocab: [
            { term: 'carry-on', translation: 'equipaje de mano', example: 'This backpack fits as a carry-on.', note: 'Vocabulario de viaje' },
            { term: 'travel light', translation: 'viajar ligero', example: 'I prefer to travel light.', note: 'Colocación' }
          ]
        }
      ],
      fallback: {
        botEn: "No problem at all! Just make sure to keep your boarding pass handy when you head through security.",
        botEs: '¡Sin ningún problema! Solo asegúrate de tener tu pase de abordar a la mano cuando pases por seguridad.',
        correction: 'Tip: "Handy" significa a la mano / fácil de alcanzar.',
        vocab: [
          { term: 'boarding pass', translation: 'pase de abordar', example: 'Show your boarding pass at the gate.', note: 'Aeropuerto' },
          { term: 'keep handy', translation: 'tener a la mano', example: 'Keep your passport handy.', note: 'Expresión cotidiana' }
        ]
      }
    },
    restaurant: {
      label: 'Café y restaurante',
      greetingEn: "Hey! Welcome in. Are you ready to order, or do you need a few more minutes to look over the menu?",
      greetingEs: '¡Hola! Bienvenido. ¿Ya estás listo para ordenar o necesitas unos minutos más para revisar el menú?',
      starters: [
        '¿Qué me recomiendas de la casa? No como nada muy picante.',
        'Quiero un café americano grande y un sándwich de pollo.',
        '¿Nos puedes traer la cuenta por favor?'
      ],
      turns: [
        {
          keywords: ['recomiend', 'picante', 'café', 'pollo', 'quiero', 'pedir', 'orden'],
          userEn: "I'd like a large Americano and a chicken sandwich, nothing too spicy.",
          botEn: "Great choice! Our grilled chicken club is a crowd-pleaser and mild. Would you like that for here or to go?",
          botEs: '¡Excelente elección! Nuestro club de pollo a la parrilla le encanta a todos y es suave. ¿Lo quieres para comer aquí o para llevar?',
          correction: 'Tip: En EE.UU. se dice "for here or to go" (aquí o para llevar).',
          vocab: [
            { term: 'for here or to go', translation: 'para comer aquí o para llevar', example: 'Two lattes to go, please.', note: 'Frase esencial' },
            { term: 'crowd-pleaser', translation: 'favorito del público / éxito seguro', example: 'That dish is a real crowd-pleaser.', note: 'Modismo' }
          ]
        },
        {
          keywords: ['cuenta', 'pagar', 'tarjeta', 'efectivo'],
          userEn: 'Could we get the check, please?',
          botEn: "Of course! I'll bring the check right over. Feel free to pay by card whenever you're ready.",
          botEs: '¡Por supuesto! Enseguida les traigo la cuenta. Pueden pagar con tarjeta cuando estén listos.',
          correction: 'Tip: "Check" (EE.UU.) o "bill" (Reino Unido) = la cuenta.',
          vocab: [
            { term: 'right over', translation: 'enseguida / ahora mismo', example: "I'll bring it right over.", note: 'Servicio al cliente' }
          ]
        }
      ],
      fallback: {
        botEn: "Sounds delicious! Let me put that order in for you right away. Anything else to drink?",
        botEs: '¡Suena delicioso! Déjame meter esa orden enseguida. ¿Algo más para tomar?',
        correction: 'Tip: Usa "I\'d like..." en vez de "I want..." para sonar más amable.',
        vocab: [
          { term: 'right away', translation: 'de inmediato', example: "I'll take care of it right away.", note: 'Muy común' }
        ]
      }
    },
    tech: {
      label: 'Tecnología y proyectos',
      greetingEn: "Hey! How's the new build coming along? Did you run into any bugs today?",
      greetingEs: '¡Hola! ¿Cómo va la nueva versión? ¿Te encontraste con algún error hoy?',
      starters: [
        'Estoy optimizando el rendimiento y arreglando un error de diseño.',
        'Quiero implementar una nueva función pero mantener el código limpio.',
        '¿Qué opinas de usar JavaScript puro sin librerías pesadas?'
      ],
      turns: [
        {
          keywords: ['rendimiento', 'error', 'bug', 'código', 'javascript', 'diseño', 'función'],
          userEn: "I'm optimizing performance and keeping the codebase clean without heavy libraries.",
          botEn: "Smart move! Keeping things lightweight really speeds up load times and makes debugging way easier down the road.",
          botEs: '¡Jugada inteligente! Mantener todo ligero acelera los tiempos de carga y facilita mucho depurar a futuro.',
          correction: 'Tip: "Run into a bug" = toparse con un error; "down the road" = más adelante / a futuro.',
          vocab: [
            { term: 'run into', translation: 'toparse con (un problema)', example: 'We ran into a small issue.', note: 'Phrasal verb' },
            { term: 'down the road', translation: 'más adelante / a futuro', example: 'This will save us time down the road.', note: 'Modismo' }
          ]
        }
      ],
      fallback: {
        botEn: "Makes sense! Shipping small iterations is usually the best way to figure out what works.",
        botEs: '¡Tiene sentido! Lanzar iteraciones pequeñas suele ser la mejor forma de descubrir qué funciona.',
        correction: 'Tip: "Figure out" = resolver / descifrar cómo funciona algo.',
        vocab: [
          { term: 'figure out', translation: 'descifrar / resolver', example: "Let's figure out the root cause.", note: 'Phrasal verb clave' }
        ]
      }
    }
  };

  const OFFLINE_DICTIONARY = [
    { en: 'figure out', es: 'descifrar / resolver', example: 'I need to figure out how this works.', note: 'Phrasal verb' },
    { en: 'get the hang of', es: 'agarrarle el truco a', example: "Once you practice, you'll get the hang of it.", note: 'Modismo' },
    { en: 'pay off', es: 'valer la pena / dar frutos', example: 'Consistent study always pays off.', note: 'Phrasal verb' },
    { en: 'run into', es: 'toparse con / encontrarse', example: 'I ran into an old friend yesterday.', note: 'Phrasal verb' },
    { en: 'catch up on', es: 'ponerse al día con', example: 'I need to catch up on my reading.', note: 'Phrasal verb' },
    { en: 'break down', es: 'desglosar / explicar por partes', example: 'Can you break down that concept?', note: 'Phrasal verb' },
    { en: 'make sense', es: 'tener sentido', example: 'Your explanation makes total sense.', note: 'Colocación' },
    { en: 'down the road', es: 'más adelante / en el futuro', example: "We'll add more features down the road.", note: 'Modismo' },
    { en: 'hands-on', es: 'práctico / directo', example: 'I prefer hands-on learning.', note: 'Adjetivo' },
    { en: 'tight deadline', es: 'fecha límite ajustada', example: 'We delivered under a tight deadline.', note: 'Negocios' },
    { en: 'travel light', es: 'viajar ligero', example: 'I always try to travel light.', note: 'Viajes' },
    { en: 'keep handy', es: 'tener a la mano', example: 'Keep your ID handy.', note: 'Cotidiano' },
    { en: 'for here or to go', es: 'para aquí o para llevar', example: 'Is that coffee for here or to go?', note: 'Restaurante' },
    { en: 'wrap up', es: 'concluir / dar por terminado', example: "Let's wrap up this meeting.", note: 'Phrasal verb' },
    { en: 'on the same page', es: 'de acuerdo / en sintonía', example: "Let's make sure we're on the same page.", note: 'Modismo' },
    { en: 'take a rain check', es: 'posponer para otra ocasión', example: 'Can I take a rain check on dinner?', note: 'Modismo' },
    { en: 'call it a day', es: 'dar por terminado el día', example: "I'm tired, let's call it a day.", note: 'Modismo' },
    { en: 'look forward to', es: 'esperar con ganas / ilusión', example: 'I look forward to hearing from you.', note: 'Seguido de -ing' }
  ];

  const STOPWORDS = new Set([
    'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'are', 'was', 'were',
    'will', 'would', 'could', 'should', 'what', 'when', 'where', 'which', 'who', 'whom',
    'they', 'them', 'their', 'there', 'here', 'been', 'being', 'about', 'into', 'over',
    'after', 'before', 'between', 'under', 'above', 'your', 'you', 'our', 'his', 'her',
    'its', 'not', 'but', 'can', 'just', 'like', 'more', 'most', 'some', 'such', 'than',
    'then', 'very', 'also', 'only', 'well', 'much', 'many', 'even', 'back', 'make', 'made'
  ]);

  // Runtime state
  const runtime = {
    container: null,
    isSending: false,
    showExtractor: false,
    dictQuery: '',
    mobilePanel: 'chat'
  };

  function getM2() {
    return Nexus.Storage.getState().m2;
  }

  // =========================================================================
  // Text-to-Speech (Native Browser Web Speech API)
  // =========================================================================

  function speakEnglish(text, rate) {
    if (!('speechSynthesis' in global)) {
      Nexus.UI.toast('Tu navegador no soporta síntesis de voz (TTS).', 'error');
      return;
    }
    const clean = String(text || '').trim();
    if (!clean) return;

    global.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = 'en-US';
    utter.rate = rate || 1.0;

    const voices = global.speechSynthesis.getVoices();
    const preferred = voices.find((v) => v.lang && v.lang.startsWith('en-') && /natural|google|samantha|daniel|alex/i.test(v.name))
      || voices.find((v) => v.lang && v.lang.startsWith('en'));
    if (preferred) utter.voice = preferred;

    global.speechSynthesis.speak(utter);
  }

  // =========================================================================
  // Gemini API + Offline Engine
  // =========================================================================

  function parseJsonSafe(rawText) {
    const trimmed = String(rawText || '').trim();
    try {
      return JSON.parse(trimmed);
    } catch (_) {
      const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
      if (match && match[1]) {
        return JSON.parse(match[1].trim());
      }
      throw new Error('Respuesta JSON inválida del modelo.');
    }
  }

  async function callGeminiTutor(userSpanishText, scenarioKey, apiKey) {
    const scenarioLabel = (SCENARIOS[scenarioKey] || SCENARIOS.daily).label;
    const recentHistory = getM2().messages.slice(-6).map((m) => {
      return m.role === 'user'
        ? `User (ES): ${m.text} | (EN): ${m.translationEn || ''}`
        : `Tutor (EN): ${m.text}`;
    }).join('\n');

    const systemPrompt = [
      'You are a friendly, natural intermediate English tutor.',
      `Active practice scenario: "${scenarioLabel}".`,
      'The user writes to you in Spanish. You MUST:',
      '1. Translate the user\'s Spanish message into natural, conversational English ("userEnglish").',
      '2. Reply in natural intermediate English ("tutorReplyEn") keeping the conversation engaging (1-3 sentences).',
      '3. Provide an accurate Spanish translation of your reply ("tutorReplyEs").',
      '4. If useful, give a brief, encouraging Spanish tip or subtle correction ("correctionNote", or empty string if none).',
      '5. Extract 2 to 3 key vocabulary words/idioms from your reply or the user\'s translated phrase ("keyVocab": array of { "term", "translation", "example", "note" }).',
      'Respond ONLY with valid JSON matching this exact schema:',
      '{ "userEnglish": string, "tutorReplyEn": string, "tutorReplyEs": string, "correctionNote": string, "keyVocab": [{ "term": string, "translation": string, "example": string, "note": string }] }'
    ].join('\n');

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{
              text: `${systemPrompt}\n\nRecent context:\n${recentHistory || '(New conversation)'}\n\nNew user message in Spanish:\n"${userSpanishText}"`
            }]
          }
        ],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const msg = errData.error && errData.error.message ? errData.error.message : `HTTP ${res.status}`;
      throw new Error(msg);
    }

    const data = await res.json();
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error('Sin respuesta de Gemini.');
    const parsed = parseJsonSafe(rawText);

    return {
      userEnglish: parsed.userEnglish || userSpanishText,
      tutorReplyEn: parsed.tutorReplyEn || "That's interesting! Tell me more about it.",
      tutorReplyEs: parsed.tutorReplyEs || '¡Qué interesante! Cuéntame más sobre eso.',
      correctionNote: parsed.correctionNote || '',
      keyVocab: Array.isArray(parsed.keyVocab) ? parsed.keyVocab : []
    };
  }

  function runOfflineTutor(userSpanishText, scenarioKey) {
    const scenario = SCENARIOS[scenarioKey] || SCENARIOS.daily;
    const lower = userSpanishText.toLowerCase();

    const matchedTurn = scenario.turns.find((t) =>
      t.keywords.some((kw) => lower.includes(kw))
    );

    if (matchedTurn) {
      return {
        userEnglish: matchedTurn.userEn,
        tutorReplyEn: matchedTurn.botEn,
        tutorReplyEs: matchedTurn.botEs,
        correctionNote: matchedTurn.correction,
        keyVocab: matchedTurn.vocab
      };
    }

    // Simple word-assisted fallback for offline mode
    return {
      userEnglish: `[Práctica Offline] "${userSpanishText}"`,
      tutorReplyEn: scenario.fallback.botEn,
      tutorReplyEs: scenario.fallback.botEs,
      correctionNote: scenario.fallback.correction,
      keyVocab: scenario.fallback.vocab
    };
  }

  // =========================================================================
  // Anki Queue & CSV Export
  // =========================================================================

  function addToAnkiQueue(front, back) {
    const m2 = getM2();
    const cleanFront = String(front || '').trim();
    const cleanBack = String(back || '').trim();
    if (!cleanFront) return;

    const duplicate = m2.ankiQueue.some((c) => c.front.toLowerCase() === cleanFront.toLowerCase());
    if (duplicate) {
      Nexus.UI.toast('Esa tarjeta ya está en tu Cola de Estudio.', 'info');
      return;
    }

    m2.ankiQueue.unshift({
      id: Nexus.Storage.uid('anki'),
      front: cleanFront,
      back: cleanBack
    });
    Nexus.Storage.save();
    renderAnkiPanelOnly();
    Nexus.UI.toast('Agregado a la Cola de Estudio Anki.', 'success');
  }

  function extractVocabularyFromText(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return 0;

    const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
    const freq = new Map();
    const firstSentence = new Map();

    sentences.forEach((sent) => {
      const words = sent.match(/[A-Za-z][A-Za-z'-]{3,}/g) || [];
      words.forEach((w) => {
        const lower = w.toLowerCase();
        if (STOPWORDS.has(lower)) return;
        freq.set(lower, (freq.get(lower) || 0) + 1);
        if (!firstSentence.has(lower)) {
          firstSentence.set(lower, sent.trim());
        }
      });
    });

    const ranked = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);

    const m2 = getM2();
    let added = 0;

    ranked.forEach(([word]) => {
      const dictHit = OFFLINE_DICTIONARY.find((d) => d.en.toLowerCase() === word);
      const ex = firstSentence.get(word) || '';
      const front = ex ? `${word} — "${ex}"` : word;
      const back = dictHit ? `${dictHit.es} (${dictHit.note})` : '(Agregar traducción en español)';
      const exists = m2.ankiQueue.some((c) => c.front.toLowerCase().startsWith(word));
      if (!exists) {
        m2.ankiQueue.unshift({
          id: Nexus.Storage.uid('anki'),
          front,
          back
        });
        added += 1;
      }
    });

    if (added > 0) {
      Nexus.Storage.save();
    }
    return added;
  }

  function escapeCsvCell(val) {
    const s = String(val == null ? '' : val).replace(/\r?\n/g, ' ');
    return `"${s.replace(/"/g, '""')}"`;
  }

  function downloadAnkiCsv() {
    const queue = getM2().ankiQueue;
    if (queue.length === 0) {
      Nexus.UI.toast('Tu cola de Anki está vacía.', 'info');
      return;
    }

    // UTF-8 BOM + comma-separated Front,Back rows ready for Anki import
    const rows = queue.map((c) => `${escapeCsvCell(c.front)},${escapeCsvCell(c.back)}`);
    const csvContent = '\uFEFF' + rows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus-anki-cards-${Nexus.Storage.todayKey()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    Nexus.UI.toast(`Descargado .CSV con ${queue.length} tarjeta(s) para Anki.`, 'success');
  }

  // =========================================================================
  // Conversation Actions
  // =========================================================================

  function ensureGreeting() {
    const m2 = getM2();
    if (m2.messages.length === 0) {
      const sc = SCENARIOS[m2.scenario] || SCENARIOS.daily;
      m2.messages.push({
        id: Nexus.Storage.uid('msg'),
        role: 'bot',
        text: sc.greetingEn,
        translationEs: sc.greetingEs,
        correctionNote: '',
        vocab: [],
        time: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
      });
      Nexus.Storage.save(true);
    }
  }

  async function sendUserMessage(rawText) {
    const text = String(rawText || '').trim();
    if (!text || runtime.isSending) return;

    const m2 = getM2();
    const nowTime = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

    const userMsg = {
      id: Nexus.Storage.uid('msg'),
      role: 'user',
      text,
      translationEn: 'Traduciendo...',
      time: nowTime
    };
    m2.messages.push(userMsg);
    runtime.isSending = true;
    renderAllPanels();

    let result;
    const hasKey = Boolean(m2.apiKey && m2.apiKey.trim());
    const isOnline = navigator.onLine !== false;

    if (hasKey && isOnline) {
      try {
        result = await callGeminiTutor(text, m2.scenario, m2.apiKey.trim());
      } catch (err) {
        console.warn('[Nexus M2] Gemini fallback to offline:', err);
        Nexus.UI.toast(`Gemini no disponible (${err.message}). Usando modo offline.`, 'info');
        result = runOfflineTutor(text, m2.scenario);
      }
    } else {
      result = runOfflineTutor(text, m2.scenario);
    }

    userMsg.translationEn = result.userEnglish;
    m2.messages.push({
      id: Nexus.Storage.uid('msg'),
      role: 'bot',
      text: result.tutorReplyEn,
      translationEs: result.tutorReplyEs,
      correctionNote: result.correctionNote,
      vocab: result.keyVocab || [],
      time: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
    });

    runtime.isSending = false;
    Nexus.Storage.save();
    renderAllPanels();
  }

  // =========================================================================
  // Rendering
  // =========================================================================

  function renderChatBodyHtml() {
    const m2 = getM2();
    const sc = SCENARIOS[m2.scenario] || SCENARIOS.daily;

    const msgsHtml = m2.messages.map((m) => {
      if (m.role === 'user') {
        return `
          <div class="m2-msg m2-msg-user">
            <div class="m2-msg-meta">
              <span>Tú (Español)</span>
              <span class="tabular-nums">${escapeHtml(m.time || '')}</span>
            </div>
            <div>${escapeHtml(m.text)}</div>
          </div>
        `;
      }
      return `
        <div class="m2-msg m2-msg-bot" data-msg-id="${m.id}">
          <div class="m2-msg-meta">
            <span>Tutor IA (English)</span>
            <span class="tabular-nums">${escapeHtml(m.time || '')}</span>
          </div>
          <div>${escapeHtml(m.text)}</div>
          ${m.correctionNote ? `<div class="m2-msg-correction">${escapeHtml(m.correctionNote)}</div>` : ''}
          <div class="m2-msg-actions">
            <button class="btn btn-xs btn-secondary" data-action="tts-normal" type="button" title="Escuchar a velocidad normal">🔊 1.0x</button>
            <button class="btn btn-xs btn-ghost" data-action="tts-slow" type="button" title="Escuchar lento (0.75x)">🐢 0.75x</button>
            <button class="btn btn-xs btn-ghost" data-action="msg-to-anki" type="button" title="Enviar frase completa a Anki">+ Anki</button>
          </div>
        </div>
      `;
    }).join('');

    const startersHtml = m2.messages.length <= 2 ? `
      <div style="margin-top:auto;padding-top:8px">
        <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:6px">Ideas rápidas para responder:</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${sc.starters.map((s) => `<button class="chip-btn" data-starter="${escapeHtml(s)}" type="button">${escapeHtml(s)}</button>`).join('')}
        </div>
      </div>
    ` : '';

    return msgsHtml + startersHtml;
  }

  function renderTranslationBodyHtml() {
    const m2 = getM2();
    const pairs = [];

    for (let i = 0; i < m2.messages.length; i += 1) {
      const m = m2.messages[i];
      if (m.role === 'user') {
        const nextBot = m2.messages[i + 1] && m2.messages[i + 1].role === 'bot' ? m2.messages[i + 1] : null;
        pairs.push({ user: m, bot: nextBot });
        if (nextBot) i += 1;
      } else if (m.role === 'bot') {
        pairs.push({ user: null, bot: m });
      }
    }

    const cardsHtml = pairs.slice().reverse().map((p) => {
      const vocabHtml = (p.bot && Array.isArray(p.bot.vocab) && p.bot.vocab.length > 0) ? `
        <div>
          <div class="m2-trans-label">Vocabulario clave</div>
          <div class="m2-vocab-list">
            ${p.bot.vocab.map((v) => `
              <span class="m2-vocab-chip" title="${escapeHtml(v.example || '')}">
                <strong>${escapeHtml(v.term)}</strong>: ${escapeHtml(v.translation)}
                <button type="button" data-action="vocab-anki" data-term="${escapeHtml(v.term)}" data-trans="${escapeHtml(v.translation)}" data-ex="${escapeHtml(v.example || '')}" data-note="${escapeHtml(v.note || '')}" title="Mandar a Anki">+</button>
              </span>
            `).join('')}
          </div>
        </div>
      ` : '';

      return `
        <div class="m2-trans-card">
          ${p.user ? `
            <div class="m2-trans-block">
              <div class="m2-trans-label">Tu frase en inglés</div>
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px">
                <span style="color:var(--accent-primary)">${escapeHtml(p.user.translationEn || '')}</span>
                <div style="display:flex;gap:4px;flex-shrink:0">
                  <button class="btn btn-xs btn-ghost" data-action="speak-text" data-rate="1" data-text="${escapeHtml(p.user.translationEn || '')}" type="button">🔊</button>
                  <button class="btn btn-xs btn-ghost" data-action="pair-anki" data-front="${escapeHtml(p.user.translationEn || '')}" data-back="${escapeHtml(p.user.text)}" type="button">+ Anki</button>
                </div>
              </div>
            </div>
          ` : ''}
          ${p.bot ? `
            <div class="m2-trans-block">
              <div class="m2-trans-label">Traducción del tutor (Español)</div>
              <div style="color:var(--text-secondary)">${escapeHtml(p.bot.translationEs || '')}</div>
            </div>
          ` : ''}
          ${vocabHtml}
        </div>
      `;
    }).join('');

    return cardsHtml || '<div class="empty-state">Las traducciones simultáneas aparecerán aquí conforme converses.</div>';
  }

  function renderDictionaryMatchesHtml() {
    const q = runtime.dictQuery.trim().toLowerCase();
    const matches = q
      ? OFFLINE_DICTIONARY.filter((d) => d.en.toLowerCase().includes(q) || d.es.toLowerCase().includes(q))
      : OFFLINE_DICTIONARY.slice(0, 4);

    if (matches.length === 0) {
      return '<div style="font-size:12px;color:var(--text-muted);padding-top:6px">Sin coincidencias en el diccionario offline.</div>';
    }

    return matches.slice(0, 4).map((d) => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--border-subtle);font-size:12px">
        <div style="min-width:0">
          <strong style="color:var(--text-primary)">${escapeHtml(d.en)}</strong>
          <span style="color:var(--text-secondary)"> — ${escapeHtml(d.es)}</span>
        </div>
        <div style="display:flex;gap:4px;flex-shrink:0">
          <button class="btn btn-xs btn-ghost" data-action="speak-text" data-rate="1" data-text="${escapeHtml(d.en)}" type="button">🔊</button>
          <button class="btn btn-xs btn-secondary" data-action="vocab-anki" data-term="${escapeHtml(d.en)}" data-trans="${escapeHtml(d.es)}" data-ex="${escapeHtml(d.example)}" data-note="${escapeHtml(d.note)}" type="button">+ Anki</button>
        </div>
      </div>
    `).join('');
  }

  function renderAnkiBodyHtml() {
    const queue = getM2().ankiQueue;
    if (queue.length === 0) {
      return '<div class="empty-state">Tu Cola de Estudio está vacía. Haz clic en <strong>+ Anki</strong> en el chat o pega un texto arriba para extraer vocabulario.</div>';
    }

    return queue.map((c, idx) => `
      <div class="m2-anki-card" data-anki-id="${c.id}">
        <div class="m2-anki-card-head">
          <span>Tarjeta #${queue.length - idx}</span>
          <div style="display:flex;gap:4px">
            <button class="btn btn-xs btn-ghost" data-action="speak-anki" type="button" title="Escuchar frente">🔊</button>
            <button class="btn btn-xs btn-danger-ghost" data-action="delete-anki" type="button" title="Quitar tarjeta">✕</button>
          </div>
        </div>
        <div>
          <label class="field-label" style="margin-bottom:2px">Frente (Inglés + ejemplo)</label>
          <textarea class="textarea input-sm" rows="2" data-action="edit-front">${escapeHtml(c.front)}</textarea>
        </div>
        <div>
          <label class="field-label" style="margin-bottom:2px">Reverso (Español + nota)</label>
          <textarea class="textarea input-sm" rows="2" data-action="edit-back">${escapeHtml(c.back)}</textarea>
        </div>
      </div>
    `).join('');
  }

  function renderAnkiPanelOnly() {
    const body = document.getElementById('m2-anki-body');
    const count = document.getElementById('m2-anki-count');
    if (body) body.innerHTML = renderAnkiBodyHtml();
    if (count) count.textContent = `${getM2().ankiQueue.length} tarjetas`;
  }

  function renderAllPanels() {
    const chatBody = document.getElementById('m2-chat-body');
    const transBody = document.getElementById('m2-trans-body');
    const ankiBody = document.getElementById('m2-anki-body');
    const ankiCount = document.getElementById('m2-anki-count');
    const sendBtn = document.getElementById('m2-send-btn');

    if (chatBody) {
      chatBody.innerHTML = renderChatBodyHtml();
      chatBody.scrollTop = chatBody.scrollHeight;
    }
    if (transBody) transBody.innerHTML = renderTranslationBodyHtml();
    if (ankiBody) ankiBody.innerHTML = renderAnkiBodyHtml();
    if (ankiCount) ankiCount.textContent = `${getM2().ankiQueue.length} tarjetas`;
    if (sendBtn) {
      sendBtn.disabled = runtime.isSending;
      sendBtn.textContent = runtime.isSending ? 'Pensando...' : 'Enviar';
    }
  }

  function openApiKeyModal() {
    const m2 = getM2();
    const existing = document.getElementById('m2-apikey-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.id = 'm2-apikey-modal';
    modal.innerHTML = `
      <div class="modal-card">
        <h2 class="modal-title">Motor IA · Google Gemini API Key</h2>
        <p class="modal-body" style="margin-bottom:12px">
          Pega tu API Key gratuita de Google Gemini (AI Studio). Se guarda <strong>únicamente en el localStorage de tu navegador</strong>. Si la dejas vacía, la app usa automáticamente el modo de práctica Offline.
        </p>
        <div class="m2-modal-input-wrap">
          <label class="field-label" for="m2-apikey-input">Gemini API Key</label>
          <input class="input" id="m2-apikey-input" type="password" placeholder="AIzaSy..." value="${escapeHtml(m2.apiKey || '')}">
        </div>
        <div class="modal-actions">
          <button class="btn btn-ghost" id="m2-apikey-clear" type="button">Usar Offline</button>
          <button class="btn btn-ghost" id="m2-apikey-cancel" type="button">Cancelar</button>
          <button class="btn btn-primary" id="m2-apikey-save" type="button">Guardar Key</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => modal.remove();
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    modal.querySelector('#m2-apikey-cancel').addEventListener('click', close);
    modal.querySelector('#m2-apikey-clear').addEventListener('click', () => {
      m2.apiKey = '';
      Nexus.Storage.save();
      close();
      render(runtime.container);
      Nexus.UI.toast('Modo Offline activado.', 'info');
    });
    modal.querySelector('#m2-apikey-save').addEventListener('click', () => {
      m2.apiKey = modal.querySelector('#m2-apikey-input').value.trim();
      Nexus.Storage.save();
      close();
      render(runtime.container);
      Nexus.UI.toast(m2.apiKey ? 'API Key de Gemini guardada localmente.' : 'Modo Offline activado.', 'success');
    });
  }

  function render(container) {
    runtime.container = container;
    ensureGreeting();
    const m2 = getM2();
    const hasGemini = Boolean(m2.apiKey && m2.apiKey.trim());

    container.innerHTML = `
      <!-- Top Toolbar -->
      <div class="m2-toolbar">
        <div class="m2-toolbar-group">
          <span class="badge ${hasGemini ? 'badge-success' : 'badge-cyan'}">
            ${hasGemini ? '● Gemini AI Activo' : '● Modo Offline Inteligente'}
          </span>
          <select class="select select-sm" id="m2-scenario-select" style="width:auto;min-width:190px" aria-label="Escenario de práctica">
            ${Object.entries(SCENARIOS).map(([k, sc]) =>
              `<option value="${k}" ${m2.scenario === k ? 'selected' : ''}>Escenario: ${escapeHtml(sc.label)}</option>`
            ).join('')}
          </select>
        </div>

        <div class="m2-toolbar-group">
          <button class="btn btn-sm btn-secondary" id="m2-btn-apikey" type="button">Configurar Gemini Key</button>
          <button class="btn btn-sm btn-ghost" id="m2-btn-reset-chat" type="button">Reiniciar chat</button>
        </div>
      </div>

      <!-- Mobile Panel Switcher (hidden on desktop) -->
      <div class="m2-mobile-tabs" id="m2-mobile-tabs" role="tablist">
        <button class="subtab-btn ${runtime.mobilePanel === 'chat' ? 'active' : ''}" data-m2-tab="chat" type="button">Chat</button>
        <button class="subtab-btn ${runtime.mobilePanel === 'trans' ? 'active' : ''}" data-m2-tab="trans" type="button">Traducción</button>
        <button class="subtab-btn ${runtime.mobilePanel === 'anki' ? 'active' : ''}" data-m2-tab="anki" type="button">Anki (${m2.ankiQueue.length})</button>
      </div>

      <!-- 3-Column Split Layout -->
      <div class="m2-grid">
        <!-- Column 1: Bilingual Chat -->
        <section class="m2-panel ${runtime.mobilePanel === 'chat' ? 'm2-mobile-active' : ''}" data-m2-panel="chat" aria-label="Chat conversacional bilingüe">
          <div class="m2-panel-head">
            <div>
              <h2 class="card-title">Chat Bilingüe</h2>
              <p class="card-subtitle">Escribe en español · Tutor responde en inglés</p>
            </div>
          </div>

          <div class="m2-panel-body" id="m2-chat-body">${renderChatBodyHtml()}</div>

          <form class="m2-chat-form" id="m2-chat-form">
            <textarea class="textarea input-sm" id="m2-chat-input" rows="2" placeholder="Escribe tu mensaje en español..." style="resize:none" required></textarea>
            <button class="btn btn-primary btn-sm" id="m2-send-btn" type="submit">Enviar</button>
          </form>
        </section>

        <!-- Column 2: Simultaneous Translation & Offline Dictionary -->
        <section class="m2-panel ${runtime.mobilePanel === 'trans' ? 'm2-mobile-active' : ''}" data-m2-panel="trans" aria-label="Traducción simultánea y vocabulario">
          <div class="m2-panel-head">
            <div>
              <h2 class="card-title">Traducción Simultánea</h2>
              <p class="card-subtitle">Espejo bilingüe + vocabulario clave</p>
            </div>
          </div>

          <div class="m2-panel-body" id="m2-trans-body">${renderTranslationBodyHtml()}</div>

          <div class="m2-dict-box">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
              <span style="font-size:11.5px;font-weight:650;color:var(--text-secondary)">Diccionario Rápido Offline</span>
            </div>
            <input class="input input-sm" id="m2-dict-search" type="search" placeholder="Buscar expresión (ej. figure out, ligero, deadline)..." value="${escapeHtml(runtime.dictQuery)}">
            <div id="m2-dict-results">${renderDictionaryMatchesHtml()}</div>
          </div>
        </section>

        <!-- Column 3: Anki Card Factory (.CSV) -->
        <section class="m2-panel m2-panel-anki ${runtime.mobilePanel === 'anki' ? 'm2-mobile-active' : ''}" data-m2-panel="anki" aria-label="Fábrica de tarjetas Anki">
          <div class="m2-panel-head">
            <div>
              <h2 class="card-title">Fábrica Anki (.CSV)</h2>
              <p class="card-subtitle" id="m2-anki-count">${m2.ankiQueue.length} tarjetas</p>
            </div>
            <button class="btn btn-xs btn-secondary" id="m2-toggle-extractor" type="button">
              ${runtime.showExtractor ? 'Ocultar extractor' : 'Extraer de texto'}
            </button>
          </div>

          <div class="m2-extractor-box ${runtime.showExtractor ? '' : 'hidden'}" id="m2-extractor-box">
            <label class="field-label" for="m2-extract-input">Pega un texto largo en inglés para extraer vocabulario</label>
            <textarea class="textarea input-sm" id="m2-extract-input" rows="3" placeholder="Paste any English article, dialogue, or paragraph here..."></textarea>
            <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:6px">
              <button class="btn btn-xs btn-primary" id="m2-run-extract" type="button">Extraer a la cola</button>
            </div>
          </div>

          <div class="m2-panel-body" id="m2-anki-body">${renderAnkiBodyHtml()}</div>

          <div class="m2-anki-footer">
            <button class="btn btn-xs btn-danger-ghost" id="m2-clear-anki" type="button">Vaciar cola</button>
            <button class="btn btn-sm btn-primary" id="m2-download-csv" type="button">Descargar .CSV para Anki</button>
          </div>
        </section>
      </div>
    `;

    bindEvents(container);
    const chatBody = document.getElementById('m2-chat-body');
    if (chatBody) chatBody.scrollTop = chatBody.scrollHeight;
  }

  function bindEvents(container) {
    const m2 = getM2();

    // Mobile panel switcher
    const mobileTabs = container.querySelector('#m2-mobile-tabs');
    if (mobileTabs) {
      mobileTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-m2-tab]');
        if (!btn) return;
        runtime.mobilePanel = btn.dataset.m2Tab;
        mobileTabs.querySelectorAll('[data-m2-tab]').forEach((b) => {
          b.classList.toggle('active', b.dataset.m2Tab === runtime.mobilePanel);
        });
        container.querySelectorAll('.m2-panel[data-m2-panel]').forEach((p) => {
          p.classList.toggle('m2-mobile-active', p.dataset.m2Panel === runtime.mobilePanel);
        });
      });
    }

    // Scenario switch
    const scSelect = container.querySelector('#m2-scenario-select');
    if (scSelect) {
      scSelect.addEventListener('change', () => {
        m2.scenario = scSelect.value;
        m2.messages = [];
        ensureGreeting();
        Nexus.Storage.save();
        renderAllPanels();
      });
    }

    // API Key modal & Reset Chat
    container.querySelector('#m2-btn-apikey').addEventListener('click', openApiKeyModal);
    container.querySelector('#m2-btn-reset-chat').addEventListener('click', () => {
      m2.messages = [];
      ensureGreeting();
      Nexus.Storage.save();
      renderAllPanels();
      Nexus.UI.toast('Conversación reiniciada.', 'info');
    });

    // Chat form & Enter-to-send
    const chatForm = container.querySelector('#m2-chat-form');
    const chatInput = container.querySelector('#m2-chat-input');
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = chatInput.value;
      chatInput.value = '';
      sendUserMessage(val);
    });
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        chatForm.dispatchEvent(new Event('submit', { cancelable: true }));
      }
    });

    // Chat body delegation (TTS, Anki, starter chips)
    container.querySelector('#m2-chat-body').addEventListener('click', (e) => {
      const starter = e.target.closest('[data-starter]');
      if (starter) {
        sendUserMessage(starter.dataset.starter);
        return;
      }

      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const msgEl = btn.closest('.m2-msg-bot');
      const msg = msgEl ? m2.messages.find((m) => m.id === msgEl.dataset.msgId) : null;
      if (!msg) return;

      if (btn.dataset.action === 'tts-normal') speakEnglish(msg.text, 1.0);
      else if (btn.dataset.action === 'tts-slow') speakEnglish(msg.text, 0.75);
      else if (btn.dataset.action === 'msg-to-anki') {
        addToAnkiQueue(msg.text, msg.translationEs || '');
      }
    });

    // Translation & Dictionary delegation
    container.querySelector('#m2-trans-body').addEventListener('click', handleSharedAction);
    container.querySelector('#m2-dict-results').addEventListener('click', handleSharedAction);

    function handleSharedAction(e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;

      if (action === 'speak-text') {
        speakEnglish(btn.dataset.text, Number(btn.dataset.rate) || 1.0);
      } else if (action === 'pair-anki') {
        addToAnkiQueue(btn.dataset.front, btn.dataset.back);
      } else if (action === 'vocab-anki') {
        const front = btn.dataset.ex ? `${btn.dataset.term} — "${btn.dataset.ex}"` : btn.dataset.term;
        const back = btn.dataset.note ? `${btn.dataset.trans} (${btn.dataset.note})` : btn.dataset.trans;
        addToAnkiQueue(front, back);
      }
    }

    // Dictionary live search
    const dictSearch = container.querySelector('#m2-dict-search');
    dictSearch.addEventListener('input', () => {
      runtime.dictQuery = dictSearch.value;
      container.querySelector('#m2-dict-results').innerHTML = renderDictionaryMatchesHtml();
    });

    // Extractor toggle & run
    const extBtn = container.querySelector('#m2-toggle-extractor');
    const extBox = container.querySelector('#m2-extractor-box');
    extBtn.addEventListener('click', () => {
      runtime.showExtractor = !runtime.showExtractor;
      extBox.classList.toggle('hidden', !runtime.showExtractor);
      extBtn.textContent = runtime.showExtractor ? 'Ocultar extractor' : 'Extraer de texto';
    });

    container.querySelector('#m2-run-extract').addEventListener('click', () => {
      const input = container.querySelector('#m2-extract-input');
      const count = extractVocabularyFromText(input.value);
      if (count > 0) {
        input.value = '';
        renderAnkiPanelOnly();
        Nexus.UI.toast(`Se extrajeron ${count} palabras clave a la cola.`, 'success');
      } else {
        Nexus.UI.toast('Pega un texto en inglés con palabras nuevas para extraer.', 'info');
      }
    });

    // Anki queue editing & deletion
    const ankiBody = container.querySelector('#m2-anki-body');
    ankiBody.addEventListener('change', (e) => {
      const cardEl = e.target.closest('.m2-anki-card');
      if (!cardEl) return;
      const card = m2.ankiQueue.find((c) => c.id === cardEl.dataset.ankiId);
      if (!card) return;
      if (e.target.dataset.action === 'edit-front') card.front = e.target.value;
      else if (e.target.dataset.action === 'edit-back') card.back = e.target.value;
      Nexus.Storage.save();
    });

    ankiBody.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const cardEl = btn.closest('.m2-anki-card');
      if (!cardEl) return;
      const id = cardEl.dataset.ankiId;

      if (btn.dataset.action === 'delete-anki') {
        m2.ankiQueue = m2.ankiQueue.filter((c) => c.id !== id);
        Nexus.Storage.save();
        renderAnkiPanelOnly();
      } else if (btn.dataset.action === 'speak-anki') {
        const card = m2.ankiQueue.find((c) => c.id === id);
        if (card) speakEnglish(card.front, 1.0);
      }
    });

    container.querySelector('#m2-clear-anki').addEventListener('click', () => {
      if (m2.ankiQueue.length === 0) return;
      m2.ankiQueue = [];
      Nexus.Storage.save();
      renderAnkiPanelOnly();
      Nexus.UI.toast('Cola de Anki vaciada.', 'info');
    });

    container.querySelector('#m2-download-csv').addEventListener('click', downloadAnkiCsv);
  }

  Nexus.Modules.m2 = {
    title: 'Laboratorio de Inglés',
    render
  };
})(window);

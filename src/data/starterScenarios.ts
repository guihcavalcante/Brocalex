import type {
  AuditoryScenario,
  LanguageCode,
  ProductionChallenge,
  ProficiencyLevel,
  StudyTopicId,
} from '../types/neural';

export interface StudyTopicOption {
  id: StudyTopicId;
  label: string;
  promptLabel: string;
  shortDesc: string;
}

export const STUDY_TOPICS: StudyTopicOption[] = [
  { id: 'livre', label: 'Dia a dia', promptLabel: 'livre', shortDesc: 'Situações variadas reais' },
  { id: 'aeroporto', label: 'Aeroporto', promptLabel: 'Aeroporto e voos', shortDesc: 'Conexões e portões' },
  { id: 'trabalho', label: 'Trabalho', promptLabel: 'Trabalho e reuniões', shortDesc: 'Prazos e negociações' },
  { id: 'cafe', label: 'Café & Cidade', promptLabel: 'Café, restaurante e cidade', shortDesc: 'Conversas espontâneas' },
  { id: 'hotel', label: 'Hotel', promptLabel: 'Hotel e hospedagem', shortDesc: 'Check-in e reservas' },
  { id: 'saude', label: 'Saúde', promptLabel: 'Farmácia e clínica médica', shortDesc: 'Sintomas e ajuda rápida' },
];

export interface WarmupChunkItem {
  id: string;
  language: LanguageCode;
  chunk: string;
  exampleNative: string;
  meaningPt: string;
  tipPt: string;
  topic: StudyTopicId;
}

export const WARMUP_CHUNKS: WarmupChunkItem[] = [
  {
    id: 'wu-en-1',
    language: 'en',
    chunk: 'caught off guard',
    exampleNative: 'The sudden gate change really caught me off guard.',
    meaningPt: 'pego de surpresa / desprevenido',
    tipPt: 'Na fala rápida, “caught off” se liga como um som único: /kɔːt-ɔf/.',
    topic: 'aeroporto',
  },
  {
    id: 'wu-en-2',
    language: 'en',
    chunk: 'meet halfway',
    exampleNative: 'I know the timeline is tight, so let’s meet halfway and ship the draft on Thursday.',
    meaningPt: 'chegar a um meio-termo justo para os dois lados',
    tipPt: 'Muito usada em negociações educadas no trabalho.',
    topic: 'trabalho',
  },
  {
    id: 'wu-en-3',
    language: 'en',
    chunk: 'figure it out',
    exampleNative: 'Don’t worry about the booking error — we’ll figure it out right now.',
    meaningPt: 'dar um jeito / descobrir como resolver',
    tipPt: 'O “t” de “it” suaviza para som de “r” leve no inglês americano: /fɪgjər-ɪɾ-aʊt/.',
    topic: 'hotel',
  },
  {
    id: 'wu-en-4',
    language: 'en',
    chunk: 'on the house',
    exampleNative: 'Sorry for the wait — this second espresso is on the house.',
    meaningPt: 'por conta da casa (cortesia)',
    tipPt: 'Expressão clássica em cafés, restaurantes e hotéis.',
    topic: 'cafe',
  },
  {
    id: 'wu-es-1',
    language: 'es',
    chunk: 'darse cuenta',
    exampleNative: 'Perdona, no me di cuenta de que habían cambiado la puerta de embarque.',
    meaningPt: 'perceber / notar algo de repente',
    tipPt: 'Evite traduzir “perceber” literalmente como “percibir” em situações cotidianas.',
    topic: 'aeroporto',
  },
  {
    id: 'wu-es-2',
    language: 'es',
    chunk: 'echar una mano',
    exampleNative: '¿Me puedes echar una mano con esta maleta antes de que salga el tren?',
    meaningPt: 'dar uma força / ajudar alguém rapidamente',
    tipPt: 'Super natural em toda a América Latina e na Espanha.',
    topic: 'cafe',
  },
  {
    id: 'wu-es-3',
    language: 'es',
    chunk: 'ponerse de acuerdo',
    exampleNative: 'Tenemos que ponernos de acuerdo sobre la fecha de entrega antes del viernes.',
    meaningPt: 'entrar em acordo / combinar algo juntos',
    tipPt: 'Lembre da preposição “de” (nunca “en acuerdo”).',
    topic: 'trabalho',
  },
  {
    id: 'wu-es-4',
    language: 'es',
    chunk: 'me viene genial',
    exampleNative: 'Si puedes cambiar la cita para las cuatro, me viene genial.',
    meaningPt: 'fica perfeito para mim / cai super bem',
    tipPt: 'Forma muito mais natural do que dizer “es perfecto para mí”.',
    topic: 'saude',
  },
];

interface TaggedAuditory extends AuditoryScenario {
  topicTag: StudyTopicId;
}

interface TaggedProduction extends ProductionChallenge {
  topicTag: StudyTopicId;
}

const STARTER_AUDITORY: TaggedAuditory[] = [
  {
    id: 'starter-aud-en-airport',
    language: 'en',
    level: 'intermediario',
    topicTag: 'aeroporto',
    domain: 'Aeroporto e Voos',
    situationTitlePt: 'Troca de portão em cima da hora',
    settingBriefPt: 'Você está correndo pelo terminal para pegar uma conexão apertada quando ouve a atendente no balcão.',
    speakerRolePt: 'Atendente de embarque',
    nativeTranscript:
      "Excuse me, if you're on the Lisbon flight, they just moved us over to gate C14. Boarding wraps up in ten minutes, so you'll want to head straight down the hall.",
    keyChunks: [
      {
        phrase: 'moved us over to',
        meaningPt: 'nos transferiram para',
        phoneticFocusPt: 'Ligação fluida entre "moved", "us" e "over".',
      },
      {
        phrase: 'wraps up',
        meaningPt: 'encerra / termina',
        phoneticFocusPt: 'O "s" liga diretamente no "u" de "up".',
      },
      {
        phrase: 'head straight down',
        meaningPt: 'seguir direto por',
        phoneticFocusPt: 'O "d" final de "head" quase some antes do "s".',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-aud-en-work',
    language: 'en',
    level: 'intermediario',
    topicTag: 'trabalho',
    domain: 'Trabalho e Reuniões',
    situationTitlePt: 'Ajuste urgente antes da apresentação',
    settingBriefPt: 'Um colega de equipe fala rapidamente com você poucos minutos antes da chamada com o cliente.',
    speakerRolePt: 'Colega de projeto',
    nativeTranscript:
      "Hey, quick heads-up: the client pushed the call back by half an hour, which actually buys us some time to double-check the budget numbers before we jump on.",
    keyChunks: [
      {
        phrase: 'quick heads-up',
        meaningPt: 'aviso rápido',
        phoneticFocusPt: 'Ligação de "heads" + "up" com som de "z".',
      },
      {
        phrase: 'pushed the call back',
        meaningPt: 'adiou a reunião',
        phoneticFocusPt: 'Contraído em ritmo rápido como "pushthe".',
      },
      {
        phrase: 'buys us some time',
        meaningPt: 'nos dá um tempo extra',
        phoneticFocusPt: 'Fusão natural entre "buys" e "us".',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-aud-en-cafe',
    language: 'en',
    level: 'iniciante',
    topicTag: 'cafe',
    domain: 'Café e Dia a Dia',
    situationTitlePt: 'Pedido trocado na cafeteria movimentada',
    settingBriefPt: 'O barista chama você no balcão durante o horário de pico da manhã para resolver um pedido.',
    speakerRolePt: 'Barista',
    nativeTranscript:
      "Sorry about that, we ran out of oat milk just a second ago. I can make your latte with almond milk instead, or swap it for an iced coffee on the house.",
    keyChunks: [
      {
        phrase: 'ran out of',
        meaningPt: 'ficamos sem / acabou',
        phoneticFocusPt: 'Pronunciado quase como "ran-ouda" na fala corrida.',
      },
      {
        phrase: 'swap it for',
        meaningPt: 'trocar por',
        phoneticFocusPt: 'Ligação do "p" com "it".',
      },
      {
        phrase: 'on the house',
        meaningPt: 'por conta da casa',
        phoneticFocusPt: 'Ênfase rítmica em "house".',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-aud-en-hotel',
    language: 'en',
    level: 'intermediario',
    topicTag: 'hotel',
    domain: 'Hotel e Hospedagem',
    situationTitlePt: 'Quarto ainda em preparo no check-in',
    settingBriefPt: 'Você chega cedo ao hotel após uma viagem longa e conversa com a recepcionista.',
    speakerRolePt: 'Recepcionista do hotel',
    nativeTranscript:
      "Your room isn't quite ready yet, since housekeeping is still finishing up. We're happy to hold your bags here and text you the minute it's all set.",
    keyChunks: [
      {
        phrase: "isn't quite ready",
        meaningPt: 'ainda não está totalmente pronto',
        phoneticFocusPt: 'Redução do "t" em "isn’t" e "quite".',
      },
      {
        phrase: 'finishing up',
        meaningPt: 'terminando os últimos detalhes',
        phoneticFocusPt: 'União natural de "-ing" com "up".',
      },
      {
        phrase: 'the minute',
        meaningPt: 'assim que / no exato instante em que',
        phoneticFocusPt: 'Substitui "as soon as" na fala cotidiana.',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-aud-en-health',
    language: 'en',
    level: 'intermediario',
    topicTag: 'saude',
    domain: 'Farmácia e Saúde',
    situationTitlePt: 'Orientação rápida na farmácia',
    settingBriefPt: 'Você pede um remédio para dor de garganta durante a viagem e ouve a recomendação do farmacêutico.',
    speakerRolePt: 'Farmacêutico',
    nativeTranscript:
      "Take one of these after dinner, because they can make you a bit drowsy. If the fever doesn't go down by tomorrow morning, you should definitely get it checked out.",
    keyChunks: [
      {
        phrase: 'a bit drowsy',
        meaningPt: 'um pouco sonolento',
        phoneticFocusPt: 'O "t" de "bit" quase não explode antes do "d".',
      },
      {
        phrase: 'go down',
        meaningPt: 'baixar (febre)',
        phoneticFocusPt: 'Colocação natural para febre ou inchaço.',
      },
      {
        phrase: 'get it checked out',
        meaningPt: 'fazer um médico examinar',
        phoneticFocusPt: 'Ligação fluida de "get-it" e "checked-out".',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-aud-es-airport',
    language: 'es',
    level: 'intermediario',
    topicTag: 'aeroporto',
    domain: 'Aeroporto e Voos',
    situationTitlePt: 'Mudança de horário no embarque',
    settingBriefPt: 'Você está esperando no portão em Madri quando a funcionária faz um aviso direto para os passageiros.',
    speakerRolePt: 'Agente de embarque',
    nativeTranscript:
      'Disculpen las molestias, el vuelo a Buenos Aires se ha retrasado unos veinte minutos por el tráfico aéreo. Les avisaremos por megafonía en cuanto empecemos a embarcar.',
    keyChunks: [
      {
        phrase: 'se ha retrasado',
        meaningPt: 'atrasou',
        phoneticFocusPt: 'Fusão rápida de "se ha" em uma única sílaba.',
      },
      {
        phrase: 'por megafonía',
        meaningPt: 'pelo sistema de som / alto-falante',
        phoneticFocusPt: 'Vocabulário real de aeroportos na Espanha.',
      },
      {
        phrase: 'en cuanto',
        meaningPt: 'assim que',
        phoneticFocusPt: 'Usado com subjuntivo ("empecemos") para futuro.',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-aud-es-work',
    language: 'es',
    level: 'intermediario',
    topicTag: 'trabalho',
    domain: 'Trabalho e Reuniões',
    situationTitlePt: 'Alinhamento antes de enviar a proposta',
    settingBriefPt: 'Sua colega de equipe liga rapidamente para combinar os últimos ajustes de um projeto.',
    speakerRolePt: 'Colega de trabalho',
    nativeTranscript:
      'Oye, antes de mandar el presupuesto al cliente, ¿te parece si le echamos un vistazo juntos? Me da miedo que se nos haya pasado algún detalle importante.',
    keyChunks: [
      {
        phrase: 'echar un vistazo',
        meaningPt: 'dar uma olhada rápida',
        phoneticFocusPt: 'Ritmo conectado entre "echamos-un".',
      },
      {
        phrase: 'me da miedo que',
        meaningPt: 'estou com receio de que',
        phoneticFocusPt: 'Fala natural para expressar preocupação.',
      },
      {
        phrase: 'se nos haya pasado',
        meaningPt: 'tenha passado batido por nós',
        phoneticFocusPt: 'Estrutura muito natural para esquecimento.',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-aud-es-cafe',
    language: 'es',
    level: 'iniciante',
    topicTag: 'cafe',
    domain: 'Café e Dia a Dia',
    situationTitlePt: 'Sugestão do garçom no almoço',
    settingBriefPt: 'Você entra em um bistrô movimentado e o garçom comenta sobre as mesas e o prato do dia.',
    speakerRolePt: 'Garçom',
    nativeTranscript:
      'Ahora mismo la terraza está llena, pero en cinco minutos se queda libre una mesa junto a la ventana. Si quieres, te voy trayendo algo de beber mientras esperas.',
    keyChunks: [
      {
        phrase: 'ahora mismo',
        meaningPt: 'neste exato momento',
        phoneticFocusPt: 'Pronunciado rápido como "aora-mismo".',
      },
      {
        phrase: 'se queda libre',
        meaningPt: 'fica vaga / libera',
        phoneticFocusPt: 'Uso idiomático de "quedarse" para mudança de estado.',
      },
      {
        phrase: 'te voy trayendo',
        meaningPt: 'já vou te trazendo',
        phoneticFocusPt: 'Gerúndio muito frequente para gentileza no atendimento.',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-aud-es-hotel',
    language: 'es',
    level: 'intermediario',
    topicTag: 'hotel',
    domain: 'Hotel e Hospedagem',
    situationTitlePt: 'Troca de quarto por barulho da rua',
    settingBriefPt: 'Você liga para a recepção à noite e ouve a solução que o recepcionista oferece.',
    speakerRolePt: 'Recepcionista',
    nativeTranscript:
      'Siento mucho el ruido de la avenida. Acabamos de liberar una habitación interior en la cuarta planta, mucho más tranquila; si te viene bien, subo ahora con las llaves nuevas.',
    keyChunks: [
      {
        phrase: 'acabamos de liberar',
        meaningPt: 'acabamos de liberar',
        phoneticFocusPt: 'Estrutura "acabar de + infinitivo" para passado imediato.',
      },
      {
        phrase: 'cuarta planta',
        meaningPt: 'quarto andar',
        phoneticFocusPt: 'Na Espanha usa-se "planta" em vez de "piso".',
      },
      {
        phrase: 'si te viene bien',
        meaningPt: 'se ficar bom para você',
        phoneticFocusPt: 'Expressão cordial muito usada no dia a dia.',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-aud-es-health',
    language: 'es',
    level: 'intermediario',
    topicTag: 'saude',
    domain: 'Farmácia e Saúde',
    situationTitlePt: 'Consulta rápida na farmácia',
    settingBriefPt: 'Você explica que torceu o tornozelo caminhando e ouve a recomendação da farmacêutica.',
    speakerRolePt: 'Farmacêutica',
    nativeTranscript:
      'Ponte esta crema fría tres veces al día y procura no apoyar demasiado el pie hoy. Si mañana sigue hinchado o te duele al caminar, mejor pásate por urgencias.',
    keyChunks: [
      {
        phrase: 'procura no',
        meaningPt: 'tente evitar / procure não',
        phoneticFocusPt: 'Falso amigo leve: significa "tente/cuide para", não "procurar objeto".',
      },
      {
        phrase: 'sigue hinchado',
        meaningPt: 'continuar inchado',
        phoneticFocusPt: 'O "h" é mudo e liga direto com "sigue".',
      },
      {
        phrase: 'pásate por urgencias',
        meaningPt: 'dê uma passada no pronto-socorro',
        phoneticFocusPt: 'Tom acolhedor e natural.',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
];

const STARTER_PRODUCTION: TaggedProduction[] = [
  {
    id: 'starter-out-en-work',
    language: 'en',
    level: 'intermediario',
    topicTag: 'trabalho',
    domain: 'Trabalho e Reuniões',
    problemTitlePt: 'Negociar um prazo apertado com seu gestor',
    problemBriefPt:
      'Seu gestor pediu o relatório completo para amanhã cedo, mas você já está cheio de entregas urgentes. Negocie um meio-termo realista sem comprometer a qualidade.',
    counterpartPromptNative:
      "I know things are busy, but the client is asking for this report by 9 AM tomorrow. Can you squeeze it in tonight?",
    anchors: [
      {
        chunk: 'have a lot on my plate',
        nuancePt: 'estar com muitas tarefas acumuladas agora',
      },
      {
        chunk: 'cut corners',
        nuancePt: 'fazer correndo sacrificando a qualidade',
      },
      {
        chunk: 'meet halfway',
        nuancePt: 'propor um meio-termo bom para ambos',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-out-en-airport',
    language: 'en',
    level: 'intermediario',
    topicTag: 'aeroporto',
    domain: 'Aeroporto e Voos',
    problemTitlePt: 'Remarcar voo após perder a conexão',
    problemBriefPt:
      'Seu voo anterior atrasou e você perdeu a conexão. Peça à atendente para te colocar no próximo voo disponível sem custo extra e verifique onde está sua mala.',
    counterpartPromptNative:
      "I see you missed the connection to Chicago. The next direct flight is almost full — how would you like to proceed?",
    anchors: [
      {
        chunk: 'caught off guard',
        nuancePt: 'pego de surpresa pelo atraso',
      },
      {
        chunk: 'make sure',
        nuancePt: 'garantir / confirmar com certeza',
      },
      {
        chunk: 'sort this out',
        nuancePt: 'resolver o problema de forma prática',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-out-en-hotel',
    language: 'en',
    level: 'iniciante',
    topicTag: 'hotel',
    domain: 'Hotel e Hospedagem',
    problemTitlePt: 'Corrigir uma cobrança indevida no check-out',
    problemBriefPt:
      'Você está saindo do hotel para o aeroporto e percebe duas cobranças de frigobar que você não consumiu. Resolva de forma educada e rápida.',
    counterpartPromptNative:
      "Here's your final bill — it looks like we have two minibar items from last night included in the total.",
    anchors: [
      {
        chunk: 'running late',
        nuancePt: 'estar atrasado / com o tempo curto',
      },
      {
        chunk: 'take a quick look',
        nuancePt: 'dar uma conferida rápida',
      },
      {
        chunk: 'take it off',
        nuancePt: 'remover um item da conta',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-out-es-work',
    language: 'es',
    level: 'intermediario',
    topicTag: 'trabalho',
    domain: 'Trabalho e Reuniões',
    problemTitlePt: 'Pedir mais um dia para entregar uma apresentação',
    problemBriefPt:
      'O cliente pediu mudanças grandes de última hora. Explique educadamente ao seu líder que precisa de mais 24 horas para entregar um trabalho sólido.',
    counterpartPromptNative:
      'El cliente acaba de cambiar los objetivos de la presentación. ¿Crees que podemos enviársela hoy antes de las seis?',
    anchors: [
      {
        chunk: 'ponernos de acuerdo',
        nuancePt: 'combinar juntos um plano realista',
      },
      {
        chunk: 'hacer las cosas con prisas',
        nuancePt: 'fazer tudo correndo e mal feito',
      },
      {
        chunk: 'me vendría genial',
        nuancePt: 'seria ótimo / ajudaria muito para mim',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
  {
    id: 'starter-out-es-cafe',
    language: 'es',
    level: 'iniciante',
    topicTag: 'cafe',
    domain: 'Café e Dia a Dia',
    problemTitlePt: 'Trocar um pedido com alergia alimentar',
    problemBriefPt:
      'Seu prato chegou com nozes, mas você tem alergia. Avise o garçom com tranquilidade e peça uma opção segura que fique pronta rápido.',
    counterpartPromptNative:
      'Aquí tienes tu ensalada especial de la casa. ¿Necesitas algo más para empezar?',
    anchors: [
      {
        chunk: 'no me di cuenta',
        nuancePt: 'não percebi na hora de pedir',
      },
      {
        chunk: 'echar una mano',
        nuancePt: 'ajudar / dar uma força',
      },
      {
        chunk: 'en lugar de',
        nuancePt: 'em vez de (trocar por outro item)',
      },
    ],
    targetChunkUsed: null,
    createdAt: 0,
  },
];

export function getStarterAuditoryScenario(
  language: LanguageCode,
  level: ProficiencyLevel,
  topic: StudyTopicId = 'livre',
): AuditoryScenario {
  const byLang = STARTER_AUDITORY.filter((s) => s.language === language);
  const byTopic = topic !== 'livre' ? byLang.filter((s) => s.topicTag === topic) : byLang;
  const pool = byTopic.length > 0 ? byTopic : byLang;
  const exactLevel = pool.find((s) => s.level === level);
  const chosen = exactLevel ?? pool[0];
  return {
    ...chosen,
    level,
    createdAt: Date.now(),
  };
}

export function getStarterProductionChallenge(
  language: LanguageCode,
  level: ProficiencyLevel,
  topic: StudyTopicId = 'livre',
): ProductionChallenge {
  const byLang = STARTER_PRODUCTION.filter((s) => s.language === language);
  const byTopic = topic !== 'livre' ? byLang.filter((s) => s.topicTag === topic) : byLang;
  const pool = byTopic.length > 0 ? byTopic : byLang;
  const exactLevel = pool.find((s) => s.level === level);
  const chosen = exactLevel ?? pool[0];
  return {
    ...chosen,
    level,
    createdAt: Date.now(),
  };
}

export function getWarmupChunks(language: LanguageCode): WarmupChunkItem[] {
  return WARMUP_CHUNKS.filter((w) => w.language === language);
}

import {
  ActivityLogItem,
  CommentItem,
  ConnectedDevice,
  ContentNature,
  FamilyProfile,
  MusicTrackPreset,
  VideoCategory,
  VideoFilterPreset,
  VideoItem,
} from '../types';

export const ALL_CATEGORIES: VideoCategory[] = [
  'Sciences',
  'Art & DIY',
  'Sport',
  'Musique',
  'Cuisine',
  'Code & Robotique',
];

export const CONTENT_NATURE_LABEL: Record<ContentNature, string> = {
  educatif: 'Éducatif',
  divertissant: 'Divertissant',
  mixte: 'Éducatif & Divertissant',
};

export const VIDEO_FILTERS: VideoFilterPreset[] = [
  { id: 'normal', label: 'Original', cssFilter: 'none' },
  { id: 'solaire', label: 'Solaire', cssFilter: 'saturate(1.35) contrast(1.06) brightness(1.04)' },
  { id: 'cinema', label: 'Cinéma', cssFilter: 'contrast(1.18) saturate(0.88) sepia(0.12)' },
  { id: 'pastel', label: 'Pastel', cssFilter: 'brightness(1.08) saturate(0.85) contrast(0.94)' },
  { id: 'retro', label: 'Rétro 90s', cssFilter: 'sepia(0.32) contrast(1.08) saturate(1.15)' },
  { id: 'contraste', label: 'Net & Vif', cssFilter: 'contrast(1.24) saturate(1.2)' },
  { id: 'nuit', label: 'Nuit Douce', cssFilter: 'brightness(0.88) hue-rotate(-10deg) saturate(1.1)' },
];

export const MUSIC_TRACKS: MusicTrackPreset[] = [
  {
    id: 'none',
    title: 'Son original uniquement',
    artist: 'Sans piste musicale',
    bpm: 0,
    notes: [],
    waveform: 'sine',
  },
  {
    id: 'lofi_etude',
    title: 'Lo-Fi Étude Calme',
    artist: 'Studio KidTok',
    bpm: 86,
    notes: [261.63, 329.63, 392.0, 493.88, 392.0, 329.63],
    waveform: 'sine',
  },
  {
    id: 'energie_pop',
    title: 'Énergie Pop Matin',
    artist: 'Collectif Junior',
    bpm: 118,
    notes: [329.63, 392.0, 440.0, 523.25, 440.0, 392.0],
    waveform: 'triangle',
  },
  {
    id: 'acoustique_douce',
    title: 'Acoustique Douce',
    artist: 'Atelier Bois',
    bpm: 94,
    notes: [220.0, 261.63, 329.63, 440.0, 329.63, 261.63],
    waveform: 'triangle',
  },
  {
    id: 'synthe_retro',
    title: 'Synthé Spatial 8-Bit',
    artist: 'Pixel Harmonie',
    bpm: 112,
    notes: [293.66, 369.99, 440.0, 587.33, 440.0, 369.99],
    waveform: 'square',
  },
  {
    id: 'percussions_nature',
    title: 'Jardin & Percussions',
    artist: 'Écho Forêt',
    bpm: 100,
    notes: [246.94, 293.66, 392.0, 493.88, 392.0, 293.66],
    waveform: 'sine',
  },
];

export const INITIAL_PROFILES: FamilyProfile[] = [
  {
    id: 'child-leo',
    name: 'Léo (9 ans)',
    role: 'child',
    ageBracket: '6-9',
    childAge: 9,
    schoolLevel: 'CM1',
    allowedCategories: ['Sciences', 'Art & DIY', 'Code & Robotique', 'Cuisine'],
    dailyLimitMinutes: 30,
    themeLimitsMinutes: {
      Sciences: 15,
      'Art & DIY': 10,
      'Code & Robotique': 15,
      Cuisine: 10,
    },
    manualAppLocked: false,
    bedtimeHour: '20:30',
    avatarColor: '#2563EB',
    approvedVideoIds: ['vid-space-1', 'vid-origami-2', 'vid-robot-4', 'vid-smoothie-5'],
  },
  {
    id: 'child-camille',
    name: 'Camille (14 ans)',
    role: 'child',
    ageBracket: '14-17',
    childAge: 14,
    schoolLevel: '3e',
    allowedCategories: ['Sciences', 'Art & DIY', 'Sport', 'Musique', 'Cuisine', 'Code & Robotique'],
    dailyLimitMinutes: 60,
    themeLimitsMinutes: {
      Sciences: 25,
      'Art & DIY': 20,
      Sport: 20,
      Musique: 20,
      Cuisine: 15,
      'Code & Robotique': 25,
    },
    manualAppLocked: false,
    bedtimeHour: '22:00',
    avatarColor: '#0D9488',
    approvedVideoIds: [
      'vid-space-1',
      'vid-origami-2',
      'vid-skate-3',
      'vid-robot-4',
      'vid-smoothie-5',
      'vid-yt-science-6',
    ],
  },
  {
    id: 'parent-marie',
    name: 'Marie (Parent)',
    role: 'parent',
    ageBracket: '18+',
    allowedCategories: ['Sciences', 'Art & DIY', 'Sport', 'Musique', 'Cuisine', 'Code & Robotique'],
    dailyLimitMinutes: 240,
    bedtimeHour: '23:59',
    avatarColor: '#334155',
    approvedVideoIds: [
      'vid-space-1',
      'vid-origami-2',
      'vid-skate-3',
      'vid-robot-4',
      'vid-smoothie-5',
      'vid-yt-science-6',
    ],
  },
];

const NOW = Date.now();

export const INITIAL_VIDEOS: VideoItem[] = [
  {
    id: 'vid-space-1',
    title: 'Le système solaire à l’échelle en 35 secondes',
    description:
      'Découvre la taille et les distances réelles des 8 planètes autour du Soleil en maquette rapide.',
    translations: {
      fr: {
        title: 'Le système solaire à l’échelle en 35 secondes',
        description:
          'Découvre la taille et les distances réelles des 8 planètes autour du Soleil en maquette rapide.',
      },
      en: {
        title: 'The Solar System to Scale in 35 Seconds',
        description:
          'Discover the real sizes and distances of all 8 planets orbiting the Sun in a quick model.',
      },
      es: {
        title: 'El sistema solar a escala en 35 segundos',
        description:
          'Descubre el tamaño y las distancias reales de los 8 planetas alrededor del Sol en una maqueta rápida.',
      },
      ar: {
        title: 'المجموعة الشمسية بمقياس حقيقي في 35 ثانية',
        description:
          'اكتشف الأحجام والمسافات الحقيقية للكواكب الثمانية حول الشمس في نموذج مبسط.',
      },
    },
    creatorName: 'Atelier Cosmos',
    platform: 'lumiclip',
    sourceUrl: '',
    embedUrl: '',
    thumbnailUrl: '/src/assets/images/video_poster_science_space_1796733469054.jpg',
    category: 'Sciences',
    ageBracket: '6-9',
    schoolLevels: ['CE2', 'CM1', 'CM2', '6e'],
    durationSec: 35,
    filterId: 'solaire',
    musicTrackId: 'synthe_retro',
    overlayText: '8 planètes autour du Soleil',
    moderationStatus: 'approved',
    likesCount: 142,
    viewsCount: 680,
    isEducational: true,
    contentNature: 'educatif',
    sceneTheme: 'cosmos',
    createdAtMs: NOW - 1000 * 60 * 60 * 5,
  },
  {
    id: 'vid-origami-2',
    title: 'Plier une grue géométrique étape par étape',
    description:
      'Apprends les plis de base avec un simple carré de papier 15x15 cm pour réussir ta grue.',
    translations: {
      fr: {
        title: 'Plier une grue géométrique étape par étape',
        description:
          'Apprends les plis de base avec un simple carré de papier 15x15 cm pour réussir ta grue.',
      },
      en: {
        title: 'Fold a Geometric Paper Crane Step by Step',
        description:
          'Learn the basic origami folds with a 15x15 cm square sheet to craft your paper crane.',
      },
      es: {
        title: 'Doblar una grulla geométrica paso a paso',
        description:
          'Aprende los pliegues básicos con un cuadrado de papel de 15x15 cm para crear tu grulla.',
      },
      ar: {
        title: 'طي طائر الكركي الهندسي خطوة بخطوة',
        description:
          'تعلّم طيّات الأوريغامي الأساسية باستخدام ورقة مربعة مقاس 15×15 سم لصنع مجسمك.',
      },
    },
    creatorName: 'Atelier Papier',
    platform: 'lumiclip',
    sourceUrl: '',
    embedUrl: '',
    thumbnailUrl: '/src/assets/images/video_poster_origami_art_1796733470891.jpg',
    category: 'Art & DIY',
    ageBracket: '6-9',
    schoolLevels: ['CP', 'CE1', 'CE2', 'CM1'],
    durationSec: 42,
    filterId: 'pastel',
    musicTrackId: 'acoustique_douce',
    overlayText: 'Carré de papier 15x15 cm',
    moderationStatus: 'approved',
    likesCount: 98,
    viewsCount: 410,
    isEducational: true,
    contentNature: 'mixte',
    sceneTheme: 'origami',
    createdAtMs: NOW - 1000 * 60 * 60 * 12,
  },
  {
    id: 'vid-robot-4',
    title: 'Programmer une matrice LED sur robot éducatif',
    description:
      'Crée une boucle simple et utilise le capteur ultrason pour afficher des émotions sur ton robot.',
    translations: {
      fr: {
        title: 'Programmer une matrice LED sur robot éducatif',
        description:
          'Crée une boucle simple et utilise le capteur ultrason pour afficher des émotions sur ton robot.',
      },
      en: {
        title: 'Program an LED Matrix on an Educational Robot',
        description:
          'Build a simple loop and use the ultrasonic sensor to display custom icons on your robot.',
      },
      es: {
        title: 'Programar una matriz LED en un robot educativo',
        description:
          'Crea un bucle sencillo y usa el sensor ultrasónico para mostrar iconos en tu robot.',
      },
      ar: {
        title: 'برمجة مصفوفة LED على روبوت تعليمي',
        description:
          'أنشئ حلقة برمجية بسيطة واستخدم مستشعر الموجات فوق الصوتية لعرض رموز على الروبوت.',
      },
    },
    creatorName: 'Code & Engrenages',
    platform: 'lumiclip',
    sourceUrl: '',
    embedUrl: '',
    thumbnailUrl: '/src/assets/images/video_poster_coding_robot_1796733471553.jpg',
    category: 'Code & Robotique',
    ageBracket: '10-13',
    schoolLevels: ['CM1', 'CM2', '6e', '5e'],
    durationSec: 48,
    filterId: 'contraste',
    musicTrackId: 'lofi_etude',
    overlayText: 'Boucle + Capteur ultrason',
    moderationStatus: 'approved',
    likesCount: 215,
    viewsCount: 890,
    isEducational: true,
    contentNature: 'educatif',
    sceneTheme: 'robot',
    createdAtMs: NOW - 1000 * 60 * 60 * 24,
  },
  {
    id: 'vid-smoothie-5',
    title: 'Bol vitaminé mangue, framboise et menthe fraîche',
    description:
      'Une recette colorée sans sucre ajouté prête en 3 minutes pour le goûter familial.',
    translations: {
      fr: {
        title: 'Bol vitaminé mangue, framboise et menthe fraîche',
        description:
          'Une recette colorée sans sucre ajouté prête en 3 minutes pour le goûter familial.',
      },
      en: {
        title: 'Mango, Raspberry & Fresh Mint Smoothie Bowl',
        description:
          'A colorful, no-added-sugar recipe ready in 3 minutes for a healthy family snack.',
      },
      es: {
        title: 'Bol vitamínico de mango, frambuesa y menta fresca',
        description:
          'Una receta colorida sin azúcar añadido lista en 3 minutos para la merienda familiar.',
      },
      ar: {
        title: 'وعاء الفيتامينات بالمانجو والتوت والنعناع الطازج',
        description:
          'وصفة ملونة دون سكر مضاف تُحضّر في 3 دقائق لوجبة عائلية خفيفة وصحية.',
      },
    },
    creatorName: 'Cuisine Famille',
    platform: 'lumiclip',
    sourceUrl: '',
    embedUrl: '',
    thumbnailUrl: '/src/assets/images/video_poster_culinary_smoothie_1796733472683.jpg',
    category: 'Cuisine',
    ageBracket: '6-9',
    schoolLevels: ['CE1', 'CE2', 'CM1', 'CM2'],
    durationSec: 28,
    filterId: 'solaire',
    musicTrackId: 'percussions_nature',
    overlayText: 'Sans sucre ajouté · 3 min',
    moderationStatus: 'approved',
    likesCount: 176,
    viewsCount: 540,
    isEducational: true,
    contentNature: 'mixte',
    sceneTheme: 'smoothie',
    createdAtMs: NOW - 1000 * 60 * 60 * 30,
  },
  {
    id: 'vid-skate-3',
    title: 'Maîtriser l’équilibre du Ollie en sécurité',
    description:
      'Placement des pieds, impulsion progressive et port du casque pour réussir ton premier Ollie.',
    translations: {
      fr: {
        title: 'Maîtriser l’équilibre du Ollie en sécurité',
        description:
          'Placement des pieds, impulsion progressive et port du casque pour réussir ton premier Ollie.',
      },
      en: {
        title: 'Master Safe Ollie Balance on a Skateboard',
        description:
          'Foot placement, controlled pop, and helmet safety tips to land your first Ollie.',
      },
      es: {
        title: 'Dominar el equilibrio del Ollie con seguridad',
        description:
          'Posición de los pies, impulso progresivo y uso del casco para lograr tu primer Ollie.',
      },
      ar: {
        title: 'إتقان توازن حركة الأولي بأمان على لوح التزلج',
        description:
          'وضع القدمين الصحيح والقفز المتدرج وارتداء الخوذة لإتقان أول حركة أولي.',
      },
    },
    creatorName: 'Skate Club Océan',
    platform: 'lumiclip',
    sourceUrl: '',
    embedUrl: '',
    thumbnailUrl: '/src/assets/images/video_poster_skate_tricks_1796733469960.jpg',
    category: 'Sport',
    ageBracket: '14-17',
    schoolLevels: ['4e', '3e', '2nde'],
    durationSec: 38,
    filterId: 'cinema',
    musicTrackId: 'energie_pop',
    overlayText: 'Casque & genouillères obligatoires',
    moderationStatus: 'approved',
    likesCount: 310,
    viewsCount: 1120,
    isEducational: false,
    contentNature: 'divertissant',
    sceneTheme: 'skate',
    createdAtMs: NOW - 1000 * 60 * 60 * 48,
  },
  {
    id: 'vid-yt-science-6',
    title: 'Comment fonctionne la poussée d’Archimède ? (YouTube)',
    description:
      'Expérience visuelle simple pour comprendre pourquoi certains objets flottent et d’autres coulent.',
    translations: {
      fr: {
        title: 'Comment fonctionne la poussée d’Archimède ? (YouTube)',
        description:
          'Expérience visuelle simple pour comprendre pourquoi certains objets flottent et d’autres coulent.',
      },
      en: {
        title: 'How Does Archimedes’ Principle Work? (YouTube)',
        description:
          'A clear visual experiment explaining why some objects float while others sink.',
      },
      es: {
        title: '¿Cómo funciona el principio de Arquímedes? (YouTube)',
        description:
          'Experimento visual sencillo para entender por qué algunos objetos flotan y otros se hunden.',
      },
      ar: {
        title: 'كيف تعمل قاعدة أرخميدس للطفو؟ (يوتيوب)',
        description:
          'تجربة بصرية مبسطة لفهم سبب طفو بعض الأجسام وغوص أخرى في الماء.',
      },
    },
    creatorName: 'Science Éclair',
    platform: 'youtube',
    sourceUrl: 'https://www.youtube.com/watch?v=0v86Yk14rf8',
    embedUrl: 'https://www.youtube-nocookie.com/embed/0v86Yk14rf8?rel=0&modestbranding=1',
    thumbnailUrl: 'https://i.ytimg.com/vi/0v86Yk14rf8/hqdefault.jpg',
    category: 'Sciences',
    ageBracket: '10-13',
    schoolLevels: ['6e', '5e', '4e', '3e'],
    durationSec: 55,
    filterId: 'normal',
    musicTrackId: 'none',
    overlayText: 'Import YouTube vérifié',
    moderationStatus: 'approved',
    likesCount: 84,
    viewsCount: 320,
    isEducational: true,
    contentNature: 'educatif',
    createdAtMs: NOW - 1000 * 60 * 60 * 60,
  },
  {
    id: 'vid-pending-7',
    title: 'Mon premier circuit domino géant dans le salon',
    description:
      '120 dominos alignés en spirale pour une réaction en chaîne filmée en famille.',
    translations: {
      fr: {
        title: 'Mon premier circuit domino géant dans le salon',
        description:
          '120 dominos alignés en spirale pour une réaction en chaîne filmée en famille.',
      },
      en: {
        title: 'My First Giant Living Room Domino Track',
        description:
          '120 dominoes arranged in a spiral chain reaction filmed safely at home.',
      },
      es: {
        title: 'Mi primer circuito gigante de dominó en casa',
        description:
          '120 fichas de dominó en espiral para una reacción en cadena grabada en familia.',
      },
      ar: {
        title: 'أول مسار دومينو عملاق لي في المنزل',
        description:
          '120 قطعة دومينو مرتبة بشكل حلزوني في تفاعل متسلسل ممتع مع العائلة.',
      },
    },
    creatorName: 'Léo (9 ans)',
    platform: 'lumiclip',
    sourceUrl: '',
    embedUrl: '',
    thumbnailUrl: '/src/assets/images/video_poster_origami_art_1796733470891.jpg',
    category: 'Art & DIY',
    ageBracket: '6-9',
    schoolLevels: ['CP', 'CE1', 'CE2', 'CM1'],
    durationSec: 22,
    filterId: 'retro',
    musicTrackId: 'energie_pop',
    overlayText: '120 dominos !',
    moderationStatus: 'pending',
    likesCount: 0,
    viewsCount: 1,
    isEducational: false,
    contentNature: 'divertissant',
    sceneTheme: 'origami',
    createdAtMs: NOW - 1000 * 60 * 25,
  },
];

export const INITIAL_COMMENTS: CommentItem[] = [
  {
    id: 'c-1',
    videoId: 'vid-space-1',
    authorProfileId: 'child-leo',
    authorName: 'Léo (9 ans)',
    text: 'Saturne avec ses anneaux est super bien expliquée !',
    moderationStatus: 'approved',
    createdAtMs: NOW - 1000 * 60 * 120,
  },
  {
    id: 'c-2',
    videoId: 'vid-space-1',
    authorProfileId: 'parent-marie',
    authorName: 'Marie (Parent)',
    text: 'Très claire cette maquette pour réviser le chapitre de sciences.',
    moderationStatus: 'approved',
    createdAtMs: NOW - 1000 * 60 * 90,
  },
  {
    id: 'c-3',
    videoId: 'vid-robot-4',
    authorProfileId: 'child-camille',
    authorName: 'Camille (14 ans)',
    text: 'Le branchement du capteur ultrason est facile à reproduire en club.',
    moderationStatus: 'approved',
    createdAtMs: NOW - 1000 * 60 * 45,
  },
];

export const INITIAL_ACTIVITY_LOGS: ActivityLogItem[] = [
  {
    id: 'log-1',
    profileId: 'child-leo',
    profileName: 'Léo (9 ans)',
    videoId: 'vid-space-1',
    videoTitle: 'Le système solaire à l’échelle en 35 secondes',
    category: 'Sciences',
    deviceName: 'Tablette Salon',
    watchedSeconds: 35,
    completed: true,
    action: 'watch',
    createdAtMs: NOW - 1000 * 60 * 180,
  },
  {
    id: 'log-2',
    profileId: 'child-leo',
    profileName: 'Léo (9 ans)',
    videoId: 'vid-origami-2',
    videoTitle: 'Plier une grue géométrique étape par étape',
    category: 'Art & DIY',
    deviceName: 'Tablette Salon',
    watchedSeconds: 42,
    completed: true,
    action: 'watch',
    createdAtMs: NOW - 1000 * 60 * 140,
  },
  {
    id: 'log-3',
    profileId: 'child-camille',
    profileName: 'Camille (14 ans)',
    videoId: 'vid-robot-4',
    videoTitle: 'Programmer une matrice LED sur robot éducatif',
    category: 'Code & Robotique',
    deviceName: 'Téléphone Camille',
    watchedSeconds: 48,
    completed: true,
    action: 'watch',
    createdAtMs: NOW - 1000 * 60 * 100,
  },
  {
    id: 'log-4',
    profileId: 'child-camille',
    profileName: 'Camille (14 ans)',
    videoId: 'vid-skate-3',
    videoTitle: 'Maîtriser l’équilibre du Ollie en sécurité',
    category: 'Sport',
    deviceName: 'Téléphone Camille',
    watchedSeconds: 26,
    completed: false,
    action: 'watch',
    createdAtMs: NOW - 1000 * 60 * 60,
  },
  {
    id: 'log-5',
    profileId: 'child-leo',
    profileName: 'Léo (9 ans)',
    videoId: 'vid-smoothie-5',
    videoTitle: 'Bol vitaminé mangue, framboise et menthe fraîche',
    category: 'Cuisine',
    deviceName: 'Ordinateur Bureau',
    watchedSeconds: 28,
    completed: true,
    action: 'watch',
    createdAtMs: NOW - 1000 * 60 * 35,
  },
];

export const INITIAL_DEVICES: ConnectedDevice[] = [
  {
    id: 'dev-tablet-salon',
    deviceName: 'Tablette Salon',
    deviceType: 'tablet',
    lastVideoId: 'vid-space-1',
    lastVideoTitle: 'Le système solaire à l’échelle en 35 secondes',
    lastPositionSec: 18,
    lastActiveAtMs: NOW - 1000 * 60 * 14,
  },
  {
    id: 'dev-mobile-camille',
    deviceName: 'Téléphone Camille',
    deviceType: 'mobile',
    lastVideoId: 'vid-robot-4',
    lastVideoTitle: 'Programmer une matrice LED sur robot éducatif',
    lastPositionSec: 32,
    lastActiveAtMs: NOW - 1000 * 60 * 52,
  },
  {
    id: 'dev-desktop-bureau',
    deviceName: 'Ordinateur Bureau (Actuel)',
    deviceType: 'desktop',
    lastVideoId: 'vid-smoothie-5',
    lastVideoTitle: 'Bol vitaminé mangue, framboise et menthe fraîche',
    lastPositionSec: 9,
    lastActiveAtMs: NOW - 1000 * 60 * 2,
  },
];

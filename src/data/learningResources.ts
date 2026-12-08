import {
  AssessmentQuestion,
  AssessmentResource,
  CourseResource,
  PdfDocumentResource,
  SchoolLevel,
} from '../types';

export const DISCOVER_COURSES: CourseResource[] = [
  {
    id: 'course-solar-system',
    title: 'Le Système Solaire & la Gravitation',
    subject: 'Sciences · Astronomie',
    description:
      'Comprendre les 8 planètes, les planètes rocheuses et gazeuses, et pourquoi la gravité maintient les orbites.',
    category: 'Sciences',
    schoolLevels: ['CE2', 'CM1', 'CM2', '6e'],
    estimatedMinutes: 12,
    difficulty: 'Débutant',
    instructor: 'Atelier Cosmos',
    linkedVideoId: 'vid-space-1',
    chapters: [
      {
        id: 'ch-1',
        title: 'Les deux familles de planètes',
        durationMin: 4,
        summary: 'Distinguer les planètes telluriques des géantes gazeuses.',
        content: [
          'Autour du Soleil tournent 8 planètes réparties en deux grandes familles. Les quatre plus proches du Soleil (Mercure, Vénus, Terre, Mars) sont dites telluriques : elles possèdent une surface solide faite de roches.',
          'Les quatre plus éloignées (Jupiter, Saturne, Uranus, Neptune) sont des géantes gazeuses ou glacées. Elles sont beaucoup plus volumineuses mais n’ont pas de sol solide où atterrir.',
        ],
        keyTakeaways: [
          'Ordre depuis le Soleil : Mercure, Vénus, Terre, Mars, Jupiter, Saturne, Uranus, Neptune.',
          '4 planètes rocheuses proches du Soleil, 4 géantes plus lointaines.',
        ],
        exampleBox: {
          label: 'Astuce mémo',
          detail: '« Mon Vieux Toutou Médor Joue Sur Un Nuage » donne les initiales des 8 planètes !',
        },
      },
      {
        id: 'ch-2',
        title: 'La gravité et les orbites',
        durationMin: 4,
        summary: 'Comment l’attraction du Soleil empêche les planètes de partir dans l’espace.',
        content: [
          'Plus un astre possède de masse, plus il attire les objets autour de lui. Le Soleil représente plus de 99 % de la masse totale du Système Solaire.',
          'Comme les planètes avancent très vite sur le côté tout en étant attirées vers le Soleil, leur trajectoire forme une ellipse fermée : c’est une orbite.',
        ],
        keyTakeaways: [
          'La Terre met 365,25 jours pour faire un tour complet autour du Soleil (une révolution).',
          'La Terre tourne sur elle-même en 24 heures, ce qui crée le jour et la nuit.',
        ],
      },
      {
        id: 'ch-3',
        title: 'La Lune et les éclipses',
        durationMin: 4,
        summary: 'Le satellite naturel de la Terre et ses phases.',
        content: [
          'La Lune met environ 29,5 jours pour effectuer un cycle complet de phases : nouvelle lune, premier quartier, pleine lune et dernier quartier.',
          'Lorsqu’elle passe exactement entre le Soleil et la Terre, elle projette une ombre : c’est une éclipse solaire.',
        ],
        keyTakeaways: [
          'La Lune ne produit pas sa propre lumière : elle reflète celle du Soleil.',
        ],
      },
    ],
  },
  {
    id: 'course-fractions-proportions',
    title: 'Fractions, Pourcentages & Proportions',
    subject: 'Mathématiques',
    description:
      'Maîtriser les fractions simples, les équivalences (1/2 = 50 %) et la règle de proportionnalité avec des cas concrets.',
    category: 'Sciences',
    schoolLevels: ['CM1', 'CM2', '6e', '5e'],
    estimatedMinutes: 15,
    difficulty: 'Débutant',
    instructor: 'Professeure Nadia · Maths',
    chapters: [
      {
        id: 'ch-fr-1',
        title: 'Numérateur et dénominateur',
        durationMin: 5,
        summary: 'Lire et représenter une fraction sur une figure ou un gâteau.',
        content: [
          'Dans une fraction a/b, le nombre du bas (dénominateur) indique en combien de parts égales on partage l’unité. Le nombre du haut (numérateur) indique combien de parts on prend.',
          'Si on coupe une pizza en 8 parts égales et qu’on en mange 3, on a mangé 3/8 de la pizza.',
        ],
        keyTakeaways: [
          'Le dénominateur ne peut jamais être égal à 0.',
          'Deux fractions sont égales si on multiplie haut et bas par le même nombre : 1/2 = 2/4 = 4/8.',
        ],
      },
      {
        id: 'ch-fr-2',
        title: 'Passer des fractions aux pourcentages',
        durationMin: 5,
        summary: 'Équivalences indispensables pour les contrôles.',
        content: [
          'Un pourcentage est une fraction sur 100. Ainsi, 50 % signifie 50/100, soit 1/2 (la moitié).',
          'De même, 25 % correspond à 1/4, 75 % correspond à 3/4, et 10 % correspond à 1/10.',
        ],
        keyTakeaways: [
          '1/4 = 0,25 = 25 % | 1/2 = 0,5 = 50 % | 3/4 = 0,75 = 75 %.',
        ],
        exampleBox: {
          label: 'Calcul rapide',
          detail: 'Pour calculer 25 % de 80 €, on divise 80 par 4, ce qui donne 20 €.',
        },
      },
      {
        id: 'ch-fr-3',
        title: 'Additionner des fractions de même dénominateur',
        durationMin: 5,
        summary: 'Addition et comparaison sans erreur classique.',
        content: [
          'Quand deux fractions ont le même dénominateur, on additionne uniquement les numérateurs et on conserve le dénominateur commun : 2/7 + 3/7 = 5/7.',
          'Attention : on n’additionne jamais les dénominateurs entre eux !',
        ],
        keyTakeaways: [
          'Toujours mettre au même dénominateur avant d’additionner ou de soustraire.',
        ],
      },
    ],
  },
  {
    id: 'course-algo-robotique',
    title: 'Algorithmique, Boucles & Capteurs Robotiques',
    subject: 'Code & Robotique',
    description:
      'Apprendre les variables, les conditions Si/Sinon, les boucles et la lecture d’un capteur ultrason sur robot éducatif.',
    category: 'Code & Robotique',
    schoolLevels: ['CM1', 'CM2', '6e', '5e', '4e'],
    estimatedMinutes: 14,
    difficulty: 'Intermédiaire',
    instructor: 'Code & Engrenages',
    linkedVideoId: 'vid-robot-4',
    chapters: [
      {
        id: 'ch-rob-1',
        title: 'Variables et Conditions (Si / Sinon)',
        durationMin: 5,
        summary: 'Prendre une décision automatique selon la distance mesurée.',
        content: [
          'Une variable est une boîte nommée qui garde une information en mémoire, par exemple `distanceCm = 18`.',
          'Une condition permet au robot d’adapter son comportement : SI `distanceCm < 20`, ALORS arrêter les moteurs et tourner à droite, SINON avancer tout droit.',
        ],
        keyTakeaways: [
          'SI / SINON évite au robot de foncer dans un mur.',
        ],
        exampleBox: {
          label: 'Pseudo-code',
          detail: 'si distance < 20 alors reculer(1s) sinon avancer()',
        },
      },
      {
        id: 'ch-rob-2',
        title: 'Les boucles « Répéter » et « Tant que »',
        durationMin: 5,
        summary: 'Éviter de réécrire dix fois la même instruction.',
        content: [
          'Une boucle `Répéter N fois` exécute un bloc d’instructions un nombre précis de fois, par exemple faire clignoter une LED 5 fois.',
          'Une boucle `Tant que` continue jusqu’à ce qu’une condition change, comme avancer tant que le bouton d’arrêt n’est pas pressé.',
        ],
        keyTakeaways: [
          'Les boucles rendent le code plus court, lisible et facile à corriger.',
        ],
      },
      {
        id: 'ch-rob-3',
        title: 'Fonctionnement du capteur ultrason',
        durationMin: 4,
        summary: 'Mesurer une distance par écho sonore comme les chauves-souris.',
        content: [
          'Le capteur envoie une impulsion sonore inaudible (ultrason) et chronomètre le temps mis par l’écho pour revenir après avoir rebondi sur un obstacle.',
          'Sachant que le son parcourt environ 340 mètres par seconde dans l’air, le microcontrôleur calcule la distance exacte en centimètres.',
        ],
        keyTakeaways: [
          'Distance = (Vitesse du son × Temps aller-retour) ÷ 2.',
        ],
      },
    ],
  },
  {
    id: 'course-archimede-densite',
    title: 'Poussée d’Archimède & Masse Volumique',
    subject: 'Physique-Chimie',
    description:
      'Comprendre la formule ρ = m/V, pourquoi un bateau en acier flotte, et résoudre les exercices types de collège.',
    category: 'Sciences',
    schoolLevels: ['6e', '5e', '4e', '3e'],
    estimatedMinutes: 16,
    difficulty: 'Intermédiaire',
    instructor: 'Science Éclair',
    linkedVideoId: 'vid-yt-science-6',
    chapters: [
      {
        id: 'ch-ar-1',
        title: 'La masse volumique (ρ = m / V)',
        durationMin: 6,
        summary: 'Comparer la densité des matériaux par rapport à l’eau.',
        content: [
          'La masse volumique ρ (rhô) mesure la masse d’un matériau par unité de volume : ρ = m / V. Pour l’eau liquide, ρ = 1 g/cm³ (soit 1 kg par litre).',
          'Un objet plein dont la masse volumique est inférieure à 1 g/cm³ (comme le liège ou l’huile) flotte sur l’eau. S’il est plus dense (fer : 7,8 g/cm³), il coule.',
        ],
        keyTakeaways: [
          'Eau = 1 kg/L = 1 g/cm³.',
          'La masse se mesure avec une balance, le volume avec une éprouvette graduée.',
        ],
      },
      {
        id: 'ch-ar-2',
        title: 'Pourquoi la poussée d’Archimède fait flotter',
        durationMin: 5,
        summary: 'Le poids du volume d’eau déplacé.',
        content: [
          'Tout corps plongé dans un fluide subit une poussée verticale dirigée vers le haut, égale au poids du volume de fluide qu’il déplace.',
          'Une coque de navire contient beaucoup d’air : son volume total est grand pour sa masse, donc sa masse volumique moyenne devient inférieure à celle de l’eau.',
        ],
        keyTakeaways: [
          'Si Poussée d’Archimède ≥ Poids de l’objet, l’objet flotte.',
        ],
      },
    ],
  },
  {
    id: 'course-pythagore-fonctions',
    title: 'Théorème de Pythagore & Fonctions Affines',
    subject: 'Mathématiques · Brevet & Lycée',
    description:
      'Méthode complète de rédaction pour Pythagore, sa réciproque et l’étude d’une fonction f(x) = ax + b.',
    category: 'Sciences',
    schoolLevels: ['4e', '3e', '2nde', '1ere', 'Terminale'],
    estimatedMinutes: 18,
    difficulty: 'Avancé',
    instructor: 'Académie LumiMath',
    chapters: [
      {
        id: 'ch-py-1',
        title: 'Calculer une longueur avec Pythagore',
        durationMin: 6,
        summary: 'Identifier l’hypoténuse et rédiger la démonstration sans perdre de points.',
        content: [
          'Dans un triangle rectangle, le carré de la longueur de l’hypoténuse (le côté le plus long, opposé à l’angle droit) est égal à la somme des carrés des deux autres côtés : BC² = AB² + AC².',
          'Exemple : si AB = 3 cm et AC = 4 cm avec un angle droit en A, alors BC² = 9 + 16 = 25, donc BC = √25 = 5 cm.',
        ],
        keyTakeaways: [
          'Toujours préciser au début : « Le triangle est rectangle en A, donc d’après le théorème de Pythagore… ».',
        ],
      },
      {
        id: 'ch-py-2',
        title: 'Réciproque de Pythagore',
        durationMin: 6,
        summary: 'Prouver qu’un triangle est ou n’est pas rectangle.',
        content: [
          'Pour vérifier si un triangle dont on connaît les 3 côtés est rectangle, on calcule séparément le carré du plus grand côté et la somme des carrés des deux autres.',
          'Si les deux résultats sont égaux, le triangle est rectangle d’après la réciproque du théorème de Pythagore.',
        ],
        keyTakeaways: [
          'Calculer les deux membres séparément avant de conclure à l’égalité.',
        ],
      },
      {
        id: 'ch-py-3',
        title: 'Fonctions linéaires et affines f(x) = ax + b',
        durationMin: 6,
        summary: 'Coefficient directeur, ordonnée à l’origine et représentation graphique.',
        content: [
          'Une fonction affine s’écrit f(x) = ax + b. Le nombre `a` est le coefficient directeur (la pente de la droite) et `b` est l’ordonnée à l’origine (la valeur f(0)).',
          'Si a > 0 la fonction est croissante ; si a < 0 elle est décroissante ; si b = 0 c’est une fonction linéaire qui passe par l’origine (0 ; 0).',
        ],
        keyTakeaways: [
          'Pour tracer une droite, il suffit de calculer les images de deux valeurs de x distinctes.',
        ],
      },
    ],
  },
  {
    id: 'course-solfege-rythmes',
    title: 'Lecture de Rythmes & Figures de Notes',
    subject: 'Musique',
    description:
      'Reconnaître la ronde, la blanche, la noire et la croche, et calculer la durée d’une mesure à 4 temps.',
    category: 'Musique',
    schoolLevels: ['CP', 'CE1', 'CE2', 'CM1', 'CM2', '6e'],
    estimatedMinutes: 10,
    difficulty: 'Débutant',
    instructor: 'Studio KidTok Musique',
    chapters: [
      {
        id: 'ch-mu-1',
        title: 'Les 4 durées essentielles',
        durationMin: 5,
        summary: 'Compter les temps avec régularité comme un métronome.',
        content: [
          'La ronde dure 4 temps, la blanche dure 2 temps, la noire dure 1 temps et la croche dure un demi-temps (deux croches = 1 temps).',
          'Dans une mesure à 4/4, la somme des durées des notes et des silences vaut toujours 4 temps.',
        ],
        keyTakeaways: [
          '1 ronde = 2 blanches = 4 noires = 8 croches.',
        ],
      },
      {
        id: 'ch-mu-2',
        title: 'Le tempo en BPM',
        durationMin: 5,
        summary: 'Comprendre la vitesse d’un morceau.',
        content: [
          'Le tempo s’exprime en BPM (Battements Par Minute). À 60 BPM, chaque noire dure exactement 1 seconde. À 120 BPM, elle dure une demi-seconde.',
        ],
        keyTakeaways: [
          'Plus le nombre de BPM est élevé, plus la musique est rapide.',
        ],
      },
    ],
  },
];

export const DISCOVER_ASSESSMENTS: AssessmentResource[] = [
  {
    id: 'exam-cm-sciences',
    kind: 'exam',
    title: 'Évaluation Nationale CM1 / CM2 — Sciences & Espace',
    subject: 'Sciences & Mathématiques',
    description:
      'Sujet complet type contrôle de fin de trimestre avec barème sur 20 et corrigé détaillé en PDF.',
    category: 'Sciences',
    schoolLevels: ['CE2', 'CM1', 'CM2'],
    durationMinutes: 15,
    passingScorePct: 60,
    difficulty: 'Débutant',
    questions: [
      {
        id: 'q-cm-1',
        type: 'qcm',
        prompt: 'Combien de planètes tournent autour du Soleil dans notre Système Solaire ?',
        options: ['6 planètes', '8 planètes', '9 planètes', '12 planètes'],
        correctAnswer: '8 planètes',
        explanation:
          'Depuis 2006, il y a officiellement 8 planètes : Mercure, Vénus, Terre, Mars, Jupiter, Saturne, Uranus et Neptune.',
        points: 4,
      },
      {
        id: 'q-cm-2',
        type: 'true_false',
        prompt: 'Vrai ou Faux : Mars et Vénus sont des planètes géantes gazeuses.',
        options: ['Vrai', 'Faux'],
        correctAnswer: 'Faux',
        explanation:
          'Faux ! Mercure, Vénus, Terre et Mars sont des planètes telluriques (rocheuses).',
        points: 3,
      },
      {
        id: 'q-cm-3',
        type: 'qcm',
        prompt: 'Quelle fraction est égale à 50 % d’un gâteau ?',
        options: ['1/4', '1/2', '3/4', '2/5'],
        correctAnswer: '1/2',
        explanation: '50 % signifie 50 sur 100, ce qui équivaut à la moitié (1/2).',
        points: 4,
      },
      {
        id: 'q-cm-4',
        type: 'fill_blank',
        prompt: 'Combien de jours environ la Terre met-elle pour faire un tour complet autour du Soleil ? (nombre entier)',
        correctAnswer: '365',
        acceptedAnswers: ['365', '365 jours', '365,25'],
        hint: 'C’est la durée d’une année civile.',
        explanation: 'La révolution de la Terre autour du Soleil dure 365,25 jours (1 an).',
        points: 4,
      },
      {
        id: 'q-cm-5',
        type: 'qcm',
        prompt: 'Calcule : 2/7 + 3/7 =',
        options: ['5/14', '5/7', '6/7', '1/7'],
        correctAnswer: '5/7',
        explanation:
          'Quand le dénominateur est identique, on additionne uniquement les numérateurs (2 + 3 = 5) et on garde 7.',
        points: 5,
      },
    ],
  },
  {
    id: 'exam-brevet-sciences',
    kind: 'exam',
    title: 'Brevet Blanc (3e / 4e) — Physique, Maths & Code',
    subject: 'Sciences & Technologie',
    description:
      'Sujet d’entraînement officiel niveau Collège combinant densité, théorème de Pythagore et algorithmique.',
    category: 'Sciences',
    schoolLevels: ['4e', '3e', '2nde'],
    durationMinutes: 20,
    passingScorePct: 60,
    difficulty: 'Avancé',
    questions: [
      {
        id: 'q-br-1',
        type: 'qcm',
        prompt: 'Un triangle ABC est rectangle en A avec AB = 6 cm et AC = 8 cm. Quelle est la longueur de l’hypoténuse BC ?',
        options: ['10 cm', '12 cm', '14 cm', '48 cm'],
        correctAnswer: '10 cm',
        explanation: 'D’après Pythagore : BC² = 6² + 8² = 36 + 64 = 100, donc BC = √100 = 10 cm.',
        points: 5,
      },
      {
        id: 'q-br-2',
        type: 'qcm',
        prompt: 'Un bloc de bois a une masse de 160 g pour un volume de 200 cm³. Quelle est sa masse volumique ρ ?',
        options: ['0,8 g/cm³', '1,25 g/cm³', '40 g/cm³', '360 g/cm³'],
        correctAnswer: '0,8 g/cm³',
        explanation: 'ρ = m / V = 160 / 200 = 0,8 g/cm³. Comme 0,8 < 1, ce bois flotte sur l’eau !',
        points: 4,
      },
      {
        id: 'q-br-3',
        type: 'true_false',
        prompt: 'Vrai ou Faux : La fonction affine f(x) = -2x + 5 est croissante.',
        options: ['Vrai', 'Faux'],
        correctAnswer: 'Faux',
        explanation:
          'Le coefficient directeur est a = -2 < 0, donc la fonction affine est strictement décroissante.',
        points: 3,
      },
      {
        id: 'q-br-4',
        type: 'fill_blank',
        prompt: 'Dans un triangle rectangle, comment appelle-t-on le côté opposé à l’angle droit ?',
        correctAnswer: 'hypoténuse',
        acceptedAnswers: ['hypotenuse', 'l hypoténuse', "l'hypoténuse", "l'hypotenuse"],
        hint: 'Commence par la lettre H.',
        explanation: 'Le côté le plus long opposé à l’angle droit s’appelle l’hypoténuse.',
        points: 4,
      },
      {
        id: 'q-br-5',
        type: 'qcm',
        prompt: 'Un capteur ultrason mesure une distance `d = 12` cm. Que fait : `si d < 15 alors tourner() sinon avancer()` ?',
        options: ['Il avance tout droit', 'Il appelle tourner()', 'Il s’éteint', 'Erreur de calcul'],
        correctAnswer: 'Il appelle tourner()',
        explanation: 'Comme 12 < 15 est vrai, la branche `alors` est exécutée : le robot tourne.',
        points: 4,
      },
    ],
  },
  {
    id: 'exam-lycee-maths',
    kind: 'exam',
    title: 'Contrôle Lycée (2nde – Terminale) — Fonctions & Logique',
    subject: 'Mathématiques & Numérique',
    description:
      'Évaluation chronométrée sur les fonctions affines, le calcul algébrique et le raisonnement logique.',
    category: 'Sciences',
    schoolLevels: ['2nde', '1ere', 'Terminale'],
    durationMinutes: 20,
    passingScorePct: 60,
    difficulty: 'Avancé',
    questions: [
      {
        id: 'q-ly-1',
        type: 'qcm',
        prompt: 'Soit f(x) = 3x - 6. Pour quelle valeur de x a-t-on f(x) = 0 ?',
        options: ['x = -2', 'x = 2', 'x = 6', 'x = 3'],
        correctAnswer: 'x = 2',
        explanation: '3x - 6 = 0 <=> 3x = 6 <=> x = 2.',
        points: 5,
      },
      {
        id: 'q-ly-2',
        type: 'qcm',
        prompt: 'Quelle est l’ordonnée à l’origine de la droite d’équation y = -4x + 7 ?',
        options: ['-4', '7', '4', '-7'],
        correctAnswer: '7',
        explanation: 'L’ordonnée à l’origine est f(0) = -4(0) + 7 = 7.',
        points: 5,
      },
      {
        id: 'q-ly-3',
        type: 'true_false',
        prompt: 'Vrai ou Faux : Une fonction linéaire est un cas particulier de fonction affine avec b = 0.',
        options: ['Vrai', 'Faux'],
        correctAnswer: 'Vrai',
        explanation: 'Oui, f(x) = ax est une fonction affine où b = 0 ; sa courbe passe par (0 ; 0).',
        points: 5,
      },
      {
        id: 'q-ly-4',
        type: 'fill_blank',
        prompt: 'Si une variable `score` vaut 10 et qu’on exécute 3 fois `score = score + 4`, quelle est sa valeur finale ?',
        correctAnswer: '22',
        acceptedAnswers: ['22'],
        explanation: '10 + (3 × 4) = 10 + 12 = 22.',
        points: 5,
      },
    ],
  },
  {
    id: 'test-quiz-cosmos',
    kind: 'test',
    title: 'Quiz Interactif : Planètes & Système Solaire',
    subject: 'Sciences · Astronomie',
    description:
      '5 défis rapides avec indices et correction immédiate pour vérifier que tu maîtrises le cours !',
    category: 'Sciences',
    schoolLevels: ['CP', 'CE1', 'CE2', 'CM1', 'CM2', '6e'],
    durationMinutes: 5,
    passingScorePct: 60,
    difficulty: 'Débutant',
    questions: [
      {
        id: 't-cos-1',
        type: 'qcm',
        prompt: 'Quelle est la planète la plus proche du Soleil ?',
        options: ['Vénus', 'Mercure', 'Mars', 'Terre'],
        correctAnswer: 'Mercure',
        hint: 'Son nom commence par M et c’est la première de la liste.',
        explanation: 'Mercure est la planète la plus proche du Soleil.',
        points: 20,
      },
      {
        id: 't-cos-2',
        type: 'true_false',
        prompt: 'Vrai ou Faux : La Lune produit sa propre lumière comme une étoile.',
        options: ['Vrai', 'Faux'],
        correctAnswer: 'Faux',
        hint: 'Pense à un miroir dans l’espace.',
        explanation: 'La Lune ne brille pas par elle-même : elle renvoie la lumière du Soleil.',
        points: 20,
      },
      {
        id: 't-cos-3',
        type: 'qcm',
        prompt: 'Combien de temps dure une rotation complète de la Terre sur elle-même ?',
        options: ['12 heures', '24 heures', '7 jours', '365 jours'],
        correctAnswer: '24 heures',
        explanation: 'La rotation sur elle-même dure 24 heures et explique l’alternance jour/nuit.',
        points: 20,
      },
      {
        id: 't-cos-4',
        type: 'fill_blank',
        prompt: 'Quelle planète célèbre possède de grands anneaux visibles facilement au télescope ?',
        correctAnswer: 'Saturne',
        acceptedAnswers: ['saturne'],
        hint: 'C’est la 6e planète en partant du Soleil.',
        explanation: 'Saturne est célèbre pour son système spectaculaire d’anneaux de glace et de roches.',
        points: 20,
      },
      {
        id: 't-cos-5',
        type: 'qcm',
        prompt: 'Quelle est la plus grande planète du Système Solaire ?',
        options: ['Terre', 'Jupiter', 'Neptune', 'Saturne'],
        correctAnswer: 'Jupiter',
        explanation: 'Jupiter est la plus massive et la plus grande des géantes gazeuses.',
        points: 20,
      },
    ],
  },
  {
    id: 'test-quiz-code-robot',
    kind: 'test',
    title: 'Test Interactif : Trouve la logique du robot !',
    subject: 'Code & Robotique',
    description:
      'Lis de petits programmes de robotique et prédis exactement ce que va faire le robot.',
    category: 'Code & Robotique',
    schoolLevels: ['CM1', 'CM2', '6e', '5e', '4e', '3e'],
    durationMinutes: 6,
    passingScorePct: 60,
    difficulty: 'Intermédiaire',
    questions: [
      {
        id: 't-rob-1',
        type: 'qcm',
        prompt: 'Si on écrit : `Répéter 4 fois : [Avancer 10 cm, Tourner à droite 90°]`, quelle figure dessine le robot ?',
        options: ['Un triangle', 'Un carré', 'Un cercle', 'Une ligne droite'],
        correctAnswer: 'Un carré',
        hint: '4 côtés égaux et 4 angles de 90°.',
        explanation: '4 segments identiques reliés par 4 angles droits forment un carré parfait !',
        points: 25,
      },
      {
        id: 't-rob-2',
        type: 'fill_blank',
        prompt: 'Une boucle affiche « Bip » 3 fois, suivie d’une autre boucle qui affiche « Bip » 2 fois. Combien de « Bip » entend-on au total ?',
        correctAnswer: '5',
        acceptedAnswers: ['5', 'cinq'],
        explanation: '3 + 2 = 5 « Bip » au total.',
        points: 25,
      },
      {
        id: 't-rob-3',
        type: 'true_false',
        prompt: 'Vrai ou Faux : Un capteur ultrason utilise des ondes sonores pour détecter les obstacles.',
        options: ['Vrai', 'Faux'],
        correctAnswer: 'Vrai',
        explanation: 'Oui, il émet un ultrason et mesure le temps de retour de l’écho.',
        points: 25,
      },
      {
        id: 't-rob-4',
        type: 'qcm',
        prompt: 'Quelle instruction sert à mémoriser le score d’un joueur dans un programme ?',
        options: ['Une variable', 'Une LED', 'Un câble USB', 'Une pause'],
        correctAnswer: 'Une variable',
        explanation: 'Une variable stocke une donnée évolutive comme un score ou une distance.',
        points: 25,
      },
    ],
  },
  {
    id: 'test-quiz-musique-cuisine',
    kind: 'test',
    title: 'Test Culture & Rythme : Musique & Nutrition',
    subject: 'Éducation Musicale & Vie Pratique',
    description:
      'Quiz ludique autour des figures de notes, du tempo BPM et des bons réflexes en cuisine saine.',
    category: 'Musique',
    schoolLevels: ['CP', 'CE1', 'CE2', 'CM1', 'CM2', '6e'],
    durationMinutes: 5,
    passingScorePct: 50,
    difficulty: 'Débutant',
    questions: [
      {
        id: 't-mu-1',
        type: 'qcm',
        prompt: 'Combien de temps dure une blanche en musique ?',
        options: ['1 temps', '2 temps', '3 temps', '4 temps'],
        correctAnswer: '2 temps',
        explanation: 'La ronde vaut 4 temps, la blanche vaut 2 temps et la noire vaut 1 temps.',
        points: 25,
      },
      {
        id: 't-mu-2',
        type: 'true_false',
        prompt: 'Vrai ou Faux : Plus le BPM est grand, plus la chanson est lente.',
        options: ['Vrai', 'Faux'],
        correctAnswer: 'Faux',
        explanation: 'BPM veut dire Battements Par Minute : plus il y en a par minute, plus c’est rapide.',
        points: 25,
      },
      {
        id: 't-mu-3',
        type: 'qcm',
        prompt: 'Combien de noires faut-il pour remplir exactement une mesure de 4 temps ?',
        options: ['2 noires', '4 noires', '8 noires', '1 noire'],
        correctAnswer: '4 noires',
        explanation: 'Chaque noire vaut 1 temps, donc 4 noires = 4 temps.',
        points: 25,
      },
      {
        id: 't-mu-4',
        type: 'qcm',
        prompt: 'Dans un bol vitaminé mangue-framboise sans sucre ajouté, d’où vient le goût sucré naturel ?',
        options: ['Du sel', 'Des fruits mûrs', 'Du poivre', 'De la farine'],
        correctAnswer: 'Des fruits mûrs',
        explanation: 'Les fruits frais apportent naturellement du fructose, des fibres et des vitamines.',
        points: 25,
      },
    ],
  },
];

export const DISCOVER_PDFS: PdfDocumentResource[] = [
  {
    id: 'pdf-fiche-cosmos',
    title: 'Fiche de Révision PDF : Le Système Solaire',
    docType: 'Cours PDF',
    subject: 'Sciences · Astronomie',
    description:
      'Résumé complet en 1 fiche imprimable : les 8 planètes, gravité, rotation, révolution et astuce mémo.',
    category: 'Sciences',
    schoolLevels: ['CE2', 'CM1', 'CM2', '6e'],
    pageCountHint: 2,
    linkedCourseId: 'course-solar-system',
    sections: [
      {
        heading: '1. Les 8 planètes dans l’ordre',
        paragraphs: [
          'Les quatre planètes proches du Soleil sont rocheuses (telluriques). Les quatre suivantes sont géantes (gazeuses ou glacées).',
        ],
        bullets: [
          'Telluriques : Mercure, Vénus, Terre, Mars',
          'Géantes : Jupiter, Saturne, Uranus, Neptune',
        ],
      },
      {
        heading: '2. Rotation et Révolution',
        paragraphs: [
          'Ne confonds pas les deux mouvements de la Terre dans l’espace :',
        ],
        bullets: [
          'Rotation sur elle-même : 24 heures (cree le jour et la nuit).',
          'Revolution autour du Soleil : 365,25 jours (cree les saisons et l’annee).',
        ],
      },
    ],
  },
  {
    id: 'pdf-fiche-fractions',
    title: 'Mémo Maths PDF : Fractions & Pourcentages',
    docType: 'Mémo PDF',
    subject: 'Mathématiques',
    description:
      'Tableau des équivalences (1/2, 1/4, 3/4, 1/10) et règles d’addition/comparaison de fractions.',
    category: 'Sciences',
    schoolLevels: ['CM1', 'CM2', '6e', '5e'],
    pageCountHint: 1,
    linkedCourseId: 'course-fractions-proportions',
    sections: [
      {
        heading: '1. Equivalences a connaitre par coeur',
        bullets: [
          '1/2 = 0,5 = 50 % (la moitie)',
          '1/4 = 0,25 = 25 % (le quart)',
          '3/4 = 0,75 = 75 % (trois quarts)',
          '1/10 = 0,1 = 10 % (le dixieme)',
        ],
      },
      {
        heading: '2. Regle d’or pour additionner',
        paragraphs: [
          'On met toujours les fractions au meme denominateur, puis on additionne uniquement les numerateurs.',
        ],
        bullets: ['Exemple : 2/5 + 1/5 = 3/5', 'Piege a eviter : ne jamais additionner 5 + 5 !'],
      },
    ],
  },
  {
    id: 'pdf-exercices-pythagore',
    title: 'Exercices Corrigés PDF : Pythagore & Fonctions',
    docType: 'Exercices corrigés PDF',
    subject: 'Mathématiques · Collège & Lycée',
    description:
      'Série d’exercices gradués avec rédaction type Brevet/Seconde et solutions pas à pas.',
    category: 'Sciences',
    schoolLevels: ['4e', '3e', '2nde', '1ere'],
    pageCountHint: 2,
    linkedCourseId: 'course-pythagore-fonctions',
    sections: [
      {
        heading: 'Exercice 1 : Calcul d’hypoténuse',
        paragraphs: [
          'Enonce : Soit RST un triangle rectangle en R tel que RS = 5 cm et RT = 12 cm. Calculer ST.',
        ],
        bullets: [
          'Corrige : Le triangle RST est rectangle en R. D’apres le theoreme de Pythagore : ST^2 = RS^2 + RT^2 = 25 + 144 = 169.',
          'Donc ST = racine(169) = 13 cm.',
        ],
      },
      {
        heading: 'Exercice 2 : Etude de fonction affine',
        paragraphs: [
          'Enonce : Soit g(x) = 2x - 8. Determiner le sens de variation et resoudre g(x) = 0.',
        ],
        bullets: [
          'Corrige : Comme a = 2 > 0, la fonction g est strictement croissante.',
          '2x - 8 = 0 donne 2x = 8 donc x = 4.',
        ],
      },
    ],
  },
  {
    id: 'pdf-memo-robotique',
    title: 'Mémo Algorithmique & Capteurs PDF',
    docType: 'Mémo PDF',
    subject: 'Code & Robotique',
    description:
      'Les blocs de base (Variables, Conditions, Boucles, Capteur Ultrason) à garder sous les yeux pendant les ateliers.',
    category: 'Code & Robotique',
    schoolLevels: ['CM1', 'CM2', '6e', '5e', '4e'],
    pageCountHint: 1,
    linkedCourseId: 'course-algo-robotique',
    sections: [
      {
        heading: 'Les 3 piliers d’un programme robotique',
        bullets: [
          'Variable : memorise une valeur (ex: distance = 14).',
          'Condition SI / SINON : choisit une action selon le capteur.',
          'Boucle REPETER : evite les repetitions inutiles et dessine des polygones.',
        ],
      },
      {
        heading: 'Formule du capteur ultrason',
        paragraphs: [
          'Le capteur emet une onde qui fait l’aller-retour jusqu’a l’obstacle : Distance = (Vitesse du son x Temps) / 2.',
        ],
      },
    ],
  },
];

export function normalizeTextAnswer(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function isQuestionCorrect(
  question: AssessmentQuestion,
  givenAnswer: string,
): boolean {
  const normalized = normalizeTextAnswer(givenAnswer);
  if (!normalized) return false;
  if (normalized === normalizeTextAnswer(question.correctAnswer)) {
    return true;
  }
  if (question.acceptedAnswers) {
    return question.acceptedAnswers.some(
      (candidate) => normalizeTextAnswer(candidate) === normalized,
    );
  }
  return false;
}

export function gradeAssessment(
  assessment: AssessmentResource,
  answersByQuestionId: Record<string, string>,
): {
  score: number;
  maxScore: number;
  pct: number;
  gradeOutOf20: number;
  passed: boolean;
  correctCount: number;
} {
  let score = 0;
  let maxScore = 0;
  let correctCount = 0;

  for (const q of assessment.questions) {
    maxScore += q.points;
    const given = answersByQuestionId[q.id] || '';
    if (isQuestionCorrect(q, given)) {
      score += q.points;
      correctCount += 1;
    }
  }

  const pct = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  const gradeOutOf20 = maxScore > 0 ? Math.round((score / maxScore) * 200) / 10 : 0;
  return {
    score,
    maxScore,
    pct,
    gradeOutOf20,
    passed: pct >= assessment.passingScorePct,
    correctCount,
  };
}

export function matchesSchoolLevel(
  levels: SchoolLevel[],
  targetLevel?: SchoolLevel,
): boolean {
  if (!targetLevel) return true;
  return levels.includes(targetLevel);
}

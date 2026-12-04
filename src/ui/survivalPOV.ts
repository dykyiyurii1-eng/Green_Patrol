/**
 * First-person (POV) illustrations for the Green Patrol Survival Mode.
 * Stylized atmospheric vector artwork showing the situation from the farmer's eyes.
 * Educational and engaging — not a horror game.
 */

export function getStepPOVHtml(stepIndex: number): string {
  switch (stepIndex) {
    case 0:
    case 1:
    case 2:
    case 3:
    case 4:
      return getDryFarmyardPOV(stepIndex);
    case 5:
    case 6:
    case 7:
      return getBedroomPOV();
    case 8:
      return getCorridorPOV();
    case 9:
    case 10:
      return getYardWindPOV();
    case 11:
      return getHillPOV();
    case 12:
      return getSmokeLowlandPOV();
    case 13:
      return getPlowedFieldPOV();
    case 14:
      return getAfterFrontPOV();
    default:
      return getDryFarmyardPOV(0);
  }
}

/** Кроки 1–5: Спекотне сухе подвір'я, сарай, периметр, тин, перший дим за посадкою */
function getDryFarmyardPOV(stepIndex: number): string {
  const showDistantSmoke = stepIndex === 4;
  const showBarrelAndFuel = stepIndex === 1;
  return `
  <svg class="survival-pov-svg" viewBox="0 0 960 520" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="df-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#38bdf8" />
        <stop offset="58%" stop-color="#bae6fd" />
        <stop offset="100%" stop-color="#fef9c3" />
      </linearGradient>
      <linearGradient id="df-ground" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#d4b158" />
        <stop offset="100%" stop-color="#a6854d" />
      </linearGradient>
    </defs>
    <rect width="960" height="270" fill="url(#df-sky)" />
    <circle cx="760" cy="85" r="46" fill="#fff3c4" opacity="0.85" />
    <circle cx="760" cy="85" r="78" fill="#fde68a" opacity="0.25" />

    ${
      showDistantSmoke
        ? `<g opacity="0.72">
             <path d="M210,250 Q240,180 310,130 T470,60 L540,110 Q380,175 270,250 Z" fill="#6b7280" />
             <path d="M225,250 Q255,195 330,155 T480,95" stroke="#9ca3af" stroke-width="18" fill="none" opacity="0.6" />
           </g>`
        : ''
    }

    <!-- Посадка на горизонті -->
    <path d="M0,260 Q90,210 180,255 T360,248 T540,252 T720,244 T960,260 L960,275 L0,275 Z" fill="#4f5d38" />

    <!-- Суха земля і двір -->
    <rect y="268" width="960" height="252" fill="url(#df-ground)" />

    <!-- Дерев'яний паркан / тин -->
    <g fill="#6d4c3d" stroke="#3e2723" stroke-width="2">
      <rect x="60" y="248" width="840" height="10" />
      <rect x="60" y="282" width="840" height="10" />
      <rect x="90" y="232" width="18" height="80" />
      <rect x="210" y="232" width="18" height="80" />
      <rect x="330" y="232" width="18" height="80" />
      <rect x="450" y="232" width="18" height="80" />
      <rect x="570" y="232" width="18" height="80" />
      <rect x="690" y="232" width="18" height="80" />
      <rect x="810" y="232" width="18" height="80" />
    </g>

    <!-- Суха пожовкла трава біля тину -->
    <g stroke="#c2a353" stroke-width="3" stroke-linecap="round">
      <line x1="120" y1="322" x2="110" y2="298" />
      <line x1="132" y1="324" x2="142" y2="296" />
      <line x1="250" y1="328" x2="242" y2="300" />
      <line x1="265" y1="326" x2="278" y2="298" />
      <line x1="650" y1="325" x2="640" y2="298" />
      <line x1="665" y1="328" x2="675" y2="300" />
    </g>

    ${
      showBarrelAndFuel
        ? `<g>
             <!-- Старі шини та каністра біля сараю -->
             <ellipse cx="230" cy="400" rx="46" ry="20" fill="#1f2937" stroke="#111827" stroke-width="3" />
             <ellipse cx="230" cy="396" rx="22" ry="9" fill="#4b5563" />
             <rect x="295" y="352" width="48" height="58" rx="6" fill="#b91c1c" stroke="#7f1d1d" stroke-width="2" />
             <rect x="307" y="344" width="16" height="10" fill="#374151" />
           </g>`
        : ''
    }

    <!-- Бочка з водою біля двору -->
    <g>
      <rect x="730" y="330" width="76" height="96" rx="10" fill="#475569" stroke="#1e293b" stroke-width="3" />
      <ellipse cx="768" cy="332" rx="38" ry="11" fill="#38bdf8" opacity="0.7" />
      <line x1="730" y1="362" x2="806" y2="362" stroke="#1e293b" stroke-width="4" />
      <line x1="730" y1="395" x2="806" y2="395" stroke="#1e293b" stroke-width="4" />
    </g>
  </svg>`;
}

/** Крок 13: Низина під хвилею густого диму */
function getSmokeLowlandPOV(): string {
  return `
  <svg class="survival-pov-svg" viewBox="0 0 960 520" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="sl-smoke" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1c1917" />
        <stop offset="60%" stop-color="#44403c" />
        <stop offset="100%" stop-color="#78716c" />
      </linearGradient>
    </defs>
    <rect width="960" height="520" fill="url(#sl-smoke)" />
    <ellipse cx="260" cy="180" rx="260" ry="95" fill="#292524" opacity="0.75" />
    <ellipse cx="690" cy="150" rx="280" ry="110" fill="#1c1917" opacity="0.7" />
    <!-- Нижній просвіт чистого повітря біля землі -->
    <rect y="390" width="960" height="130" fill="#5c4e38" opacity="0.88" />
    <rect y="370" width="960" height="30" fill="#a8a29e" opacity="0.25" />
  </svg>`;
}

/** Крок 15: Після проходження фронту — вигоріла земля та проблиски рятувальників */
function getAfterFrontPOV(): string {
  return `
  <svg class="survival-pov-svg" viewBox="0 0 960 520" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="af-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#475569" />
        <stop offset="100%" stop-color="#94a3b8" />
      </linearGradient>
    </defs>
    <rect width="960" height="260" fill="url(#af-sky)" />
    <rect y="260" width="960" height="260" fill="#292524" />
    <!-- Дорога до рятувальників -->
    <polygon points="430,260 530,260 660,520 300,520" fill="#57534e" />
    <!-- Пожежна машина на горизонті з синім проблиском -->
    <rect x="445" y="232" width="70" height="28" rx="4" fill="#dc2626" />
    <rect x="492" y="237" width="18" height="12" fill="#e2e8f0" />
    <circle cx="465" cy="228" r="10" fill="#38bdf8" opacity="0.9" />
    <circle cx="465" cy="228" r="24" fill="#38bdf8" opacity="0.3" />
    <circle cx="458" cy="260" r="6" fill="#0f172a" />
    <circle cx="502" cy="260" r="6" fill="#0f172a" />
  </svg>`;
}

/** Крок 1: Спальня — погляд з ліжка на вікно та одяг на стільці */
function getBedroomPOV(): string {
  return `
  <svg class="survival-pov-svg" viewBox="0 0 960 520" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="p1-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#7dd3fc" />
        <stop offset="60%" stop-color="#fde68a" />
        <stop offset="100%" stop-color="#f59e0b" />
      </linearGradient>
      <linearGradient id="p1-wall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#8a6d50" />
        <stop offset="100%" stop-color="#614a35" />
      </linearGradient>
      <linearGradient id="p1-floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#6b4c35" />
        <stop offset="100%" stop-color="#8b6647" />
      </linearGradient>
      <linearGradient id="p1-sunbeam" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="rgba(255, 210, 150, 0.35)" />
        <stop offset="100%" stop-color="rgba(255, 180, 100, 0)" />
      </linearGradient>
      <filter id="p1-blur">
        <feGaussianBlur stdDeviation="6" />
      </filter>
    </defs>

    <!-- Стеля -->
    <polygon points="0,0 960,0 800,120 160,120" fill="#241a12" />
    <line x1="280" y1="40" x2="680" y2="40" stroke="#19110a" stroke-width="8" />
    <line x1="200" y1="80" x2="760" y2="80" stroke="#19110a" stroke-width="8" />

    <!-- Задня дерев'яна стіна -->
    <rect x="160" y="120" width="640" height="240" fill="url(#p1-wall)" />
    <!-- Горизонтальні бруси зрубу -->
    <g stroke="#1b120b" stroke-width="3" opacity="0.65">
      <line x1="160" y1="150" x2="800" y2="150" />
      <line x1="160" y1="180" x2="800" y2="180" />
      <line x1="160" y1="210" x2="800" y2="210" />
      <line x1="160" y1="240" x2="800" y2="240" />
      <line x1="160" y1="270" x2="800" y2="270" />
      <line x1="160" y1="300" x2="800" y2="300" />
      <line x1="160" y1="330" x2="800" y2="330" />
    </g>

    <!-- Ліва стіна (перспектива) -->
    <polygon points="0,0 160,120 160,360 0,520" fill="#2f2116" />
    <!-- Права стіна (перспектива) -->
    <polygon points="960,0 800,120 800,360 960,520" fill="#291d14" />

    <!-- Підлога з мостинами -->
    <polygon points="0,520 160,360 800,360 960,520" fill="url(#p1-floor)" />
    <g stroke="#1e130b" stroke-width="2" opacity="0.55">
      <line x1="260" y1="360" x2="180" y2="520" />
      <line x1="380" y1="360" x2="340" y2="520" />
      <line x1="480" y1="360" x2="480" y2="520" />
      <line x1="580" y1="360" x2="620" y2="520" />
      <line x1="700" y1="360" x2="780" y2="520" />
    </g>

    <!-- ВІКНО НА ЦЕНТРАЛЬНІЙ СТІНІ -->
    <rect x="360" y="140" width="240" height="180" fill="url(#p1-sky)" />
    <!-- Силуети дерев і лісу за вікном -->
    <polygon points="370,290 395,220 420,290" fill="#2c3a2a" />
    <polygon points="410,290 435,200 460,290" fill="#202c1f" />
    <polygon points="450,290 475,230 500,290" fill="#2c3a2a" />
    <polygon points="530,290 560,210 590,290" fill="#202c1f" />

    <!-- Клуби диму за вікном на тлі заграви -->
    <circle cx="490" cy="200" r="38" fill="#e8a06e" opacity="0.65" filter="url(#p1-blur)" />
    <circle cx="530" cy="180" r="45" fill="#f0b882" opacity="0.55" filter="url(#p1-blur)" />
    <circle cx="440" cy="190" r="32" fill="#d97236" opacity="0.5" filter="url(#p1-blur)" />

    <!-- Рама вікна з хрестовиною -->
    <rect x="354" y="134" width="252" height="192" fill="none" stroke="#543820" stroke-width="12" />
    <line x1="480" y1="140" x2="480" y2="320" stroke="#543820" stroke-width="8" />
    <line x1="360" y1="220" x2="600" y2="220" stroke="#543820" stroke-width="8" />
    <!-- Підвіконня -->
    <rect x="340" y="322" width="280" height="14" fill="#704b2b" rx="2" />

    <!-- Світловий промінь крізь вікно -->
    <polygon points="360,140 600,140 760,460 220,460" fill="url(#p1-sunbeam)" />

    <!-- Ліжко на передньому плані зліва -->
    <path d="M-20,380 Q100,360 220,390 L200,530 L-20,530 Z" fill="#3a5068" />
    <path d="M0,380 Q110,365 210,390 L180,440 Q80,410 -10,430 Z" fill="#f5efe6" />
    <ellipse cx="60" cy="385" rx="55" ry="24" fill="#ded7cb" />

    <!-- Стілець / лава праворуч із розкладеним одягом -->
    <rect x="710" y="360" width="130" height="14" fill="#5c3f29" rx="2" />
    <rect x="725" y="374" width="14" height="130" fill="#462f1e" />
    <rect x="815" y="374" width="14" height="130" fill="#462f1e" />

    <!-- Варіант А: синтетичний спортивний костюм (яскраво-синій із білими смугами) -->
    <path d="M720,345 C730,325 765,325 775,345 L770,362 L722,362 Z" fill="#2563eb" />
    <path d="M740,328 L744,360" stroke="#ffffff" stroke-width="2.5" />
    <path d="M746,328 L750,360" stroke="#ffffff" stroke-width="2.5" />

    <!-- Варіант Б: бавовняна сорочка та міцні джинси -->
    <path d="M780,340 C790,320 825,322 835,342 L830,362 L782,362 Z" fill="#d9774a" />
    <path d="M790,362 L825,362 L820,380 L792,380 Z" fill="#3b5278" />
  </svg>`;
}

/** Крок 2: Задимлений коридор — погляд уздовж коридору (дим угорі, чисте повітря внизу) */
function getCorridorPOV(): string {
  return `
  <svg class="survival-pov-svg" viewBox="0 0 960 520" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="p2-smoke" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#181c19" stop-opacity="0.96" />
        <stop offset="45%" stop-color="#2d332f" stop-opacity="0.88" />
        <stop offset="68%" stop-color="#4a3f36" stop-opacity="0.65" />
        <stop offset="100%" stop-color="#5a4533" stop-opacity="0.05" />
      </linearGradient>
      <linearGradient id="p2-fireglow" x1="1" y1="0.5" x2="0" y2="0.5">
        <stop offset="0%" stop-color="rgba(240, 100, 30, 0.75)" />
        <stop offset="60%" stop-color="rgba(220, 80, 20, 0.25)" />
        <stop offset="100%" stop-color="rgba(0, 0, 0, 0)" />
      </linearGradient>
      <filter id="p2-blur">
        <feGaussianBlur stdDeviation="8" />
      </filter>
    </defs>

    <!-- Стіни та перспектива коридору -->
    <rect x="0" y="0" width="960" height="520" fill="#14110e" />

    <!-- Задня стіна коридору з вихідними дверима -->
    <rect x="380" y="140" width="200" height="240" fill="#201812" />
    <!-- Вихідні двері з щілиною світла -->
    <rect x="430" y="170" width="100" height="210" fill="#3a2516" stroke="#543721" stroke-width="4" />
    <!-- Світло з-під дверей і навколо рами -->
    <rect x="428" y="376" width="104" height="6" fill="#fef3c7" opacity="0.85" filter="url(#p2-blur)" />
    <rect x="526" y="170" width="4" height="210" fill="#fef3c7" opacity="0.45" filter="url(#p2-blur)" />
    <!-- Дверна ручка -->
    <circle cx="515" cy="285" r="4" fill="#d4af37" />

    <!-- Ліва стіна коридору -->
    <polygon points="0,0 380,140 380,380 0,520" fill="#2b1f16" />
    <g stroke="#1a120c" stroke-width="3" opacity="0.7">
      <line x1="0" y1="130" x2="380" y2="200" />
      <line x1="0" y1="260" x2="380" y2="260" />
      <line x1="0" y1="390" x2="380" y2="320" />
    </g>

    <!-- Права стіна коридору (з палаючим бічним проходом) -->
    <polygon points="960,0 580,140 580,380 960,520" fill="#241a12" />
    <!-- Дверний отвір праворуч з відблисками пожежі -->
    <polygon points="700,200 860,140 860,440 700,340" fill="#160e08" stroke="#442a17" stroke-width="4" />
    <polygon points="705,205 855,145 855,435 705,335" fill="url(#p2-fireglow)" />

    <!-- Підлога коридору (дерев'яні дошки) -->
    <polygon points="0,520 380,380 580,380 960,520" fill="#382518" />
    <!-- Доріжка / постілка вздовж коридору -->
    <polygon points="320,520 440,380 520,380 640,520" fill="#2d4a36" />
    <polygon points="340,520 450,380 510,380 620,520" fill="#3f6b4d" stroke="#1d3023" stroke-width="2" />

    <!-- Відблиски полум'я на підлозі праворуч -->
    <polygon points="580,380 960,520 620,520 480,380" fill="url(#p2-fireglow)" opacity="0.6" />

    <!-- ШАР ЇДКОГО ТЕМНОГО ДИМУ ПІД СТЕЛЕЮ (верхівка 60%) -->
    <rect x="0" y="0" width="960" height="340" fill="url(#p2-smoke)" />
    <!-- Клубочіння диму -->
    <circle cx="280" cy="120" r="95" fill="#181d19" opacity="0.85" filter="url(#p2-blur)" />
    <circle cx="480" cy="90" r="110" fill="#121413" opacity="0.9" filter="url(#p2-blur)" />
    <circle cx="680" cy="110" r="105" fill="#1e2420" opacity="0.8" filter="url(#p2-blur)" />
    <circle cx="380" cy="200" r="70" fill="#38312b" opacity="0.65" filter="url(#p2-blur)" />
    <circle cx="560" cy="190" r="75" fill="#4a3628" opacity="0.6" filter="url(#p2-blur)" />

    <!-- Чиста зона біля підлоги (внизу чисто і видно шлях) -->
    <rect x="0" y="380" width="960" height="140" fill="rgba(255, 230, 200, 0.04)" />
    <!-- Мокра ганчірка / відро на передньому плані зліва -->
    <rect x="180" y="440" width="40" height="36" fill="#52525b" rx="3" />
    <path d="M175,446 C190,430 215,432 230,448 L220,465 L178,460 Z" fill="#e2e8f0" opacity="0.85" />
  </svg>`;
}

/** Крок 3: Подвір'я та шалений вітер — вітер несе вогонь вправо, зліва вільний шлях */
function getYardWindPOV(): string {
  return `
  <svg class="survival-pov-svg" viewBox="0 0 960 520" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="p3-sky" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#60a5fa" />
        <stop offset="35%" stop-color="#93c5fd" />
        <stop offset="65%" stop-color="#f59e0b" />
        <stop offset="100%" stop-color="#dc2626" />
      </linearGradient>
      <linearGradient id="p3-fire" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fef08a" />
        <stop offset="30%" stop-color="#f97316" />
        <stop offset="100%" stop-color="#b91c1c" />
      </linearGradient>
      <filter id="p3-blur">
        <feGaussianBlur stdDeviation="7" />
      </filter>
    </defs>

    <!-- Небо: зліва відносно ясне, справа вогняне від пожежі -->
    <rect x="0" y="0" width="960" height="340" fill="url(#p3-sky)" />

    <!-- Дим, що летить горизонтально ВПРАВО за сильним вітром -->
    <g opacity="0.65" filter="url(#p3-blur)">
      <ellipse cx="600" cy="140" rx="220" ry="45" fill="#52525b" transform="rotate(8, 600, 140)" />
      <ellipse cx="780" cy="180" rx="260" ry="55" fill="#3f3f46" transform="rotate(6, 780, 180)" />
      <ellipse cx="720" cy="230" rx="280" ry="40" fill="#f97316" transform="rotate(4, 720, 230)" />
      <ellipse cx="850" cy="120" rx="190" ry="50" fill="#1c1917" transform="rotate(10, 850, 120)" />
    </g>

    <!-- Горизонт і поле -->
    <!-- Права сторона: палаюче поле, стіна вогню стелиться вправо -->
    <polygon points="480,290 960,280 960,400 480,410" fill="#713f12" />
    <g fill="url(#p3-fire)">
      <polygon points="560,290 580,240 600,290" />
      <polygon points="590,290 620,220 645,290" />
      <polygon points="635,290 670,210 705,290" />
      <polygon points="695,290 735,200 770,290" />
      <polygon points="760,290 810,190 855,290" />
      <polygon points="840,290 890,205 940,290" />
      <polygon points="910,290 945,225 960,290" />
    </g>

    <!-- Ліва сторона: безпечна відкрита дорога і зелені дерева -->
    <polygon points="0,290 480,290 480,410 0,400" fill="#2d5a37" />
    <!-- Дорога вліво (вільний шлях) -->
    <path d="M420,380 Q250,330 0,330 L0,370 Q280,365 440,430 Z" fill="#a1887f" />

    <!-- Дерева, нахилені вітром вправо -->
    <g transform="skewX(-18) translate(80, 0)">
      <line x1="280" y1="310" x2="280" y2="240" stroke="#3e2723" stroke-width="6" />
      <circle cx="280" cy="225" r="28" fill="#386b40" />
      <line x1="210" y1="320" x2="210" y2="250" stroke="#3e2723" stroke-width="7" />
      <circle cx="210" cy="230" r="34" fill="#2e5834" />
      <line x1="140" y1="330" x2="140" y2="265" stroke="#3e2723" stroke-width="6" />
      <circle cx="140" cy="245" r="26" fill="#386b40" />
    </g>

    <!-- Трава на подвір'ї, сильно нахилена вправо -->
    <polygon points="0,380 960,370 960,520 0,520" fill="#3e6b43" />
    <g stroke="#294d30" stroke-width="2.5">
      <line x1="100" y1="460" x2="125" y2="445" />
      <line x1="105" y1="460" x2="132" y2="448" />
      <line x1="240" y1="480" x2="270" y2="465" />
      <line x1="420" y1="450" x2="455" y2="435" />
      <line x1="600" y1="470" x2="635" y2="455" />
      <line x1="780" y1="490" x2="815" y2="475" />
    </g>

    <!-- Дерев'яний паркан подвір'я на передньому плані -->
    <rect x="0" y="440" width="960" height="12" fill="#795548" />
    <rect x="0" y="480" width="960" height="12" fill="#5d4037" />
    <g fill="#8d6e63" stroke="#4e342e" stroke-width="1.5">
      <polygon points="80,420 90,410 100,420 100,520 80,520" />
      <polygon points="200,420 210,410 220,420 220,520 200,520" />
      <polygon points="320,420 330,410 340,420 340,520 320,520" />
      <polygon points="440,420 450,410 460,420 460,520 440,520" />
      <polygon points="560,420 570,410 580,420 580,520 560,520" />
      <polygon points="680,420 690,410 700,420 700,520 680,520" />
      <polygon points="800,420 810,410 820,420 820,520 800,520" />
    </g>

    <!-- Стрілка вітру (ЗХ -> СХ / ВПРАВО) -->
    <rect x="70" y="40" width="220" height="42" fill="rgba(24, 30, 27, 0.85)" rx="6" stroke="#e2b86b" stroke-width="1.5" />
    <text x="85" y="66" font-family="monospace" font-size="14" font-weight="bold" fill="#fef08a">ВІТЕР ШАЛЕНИЙ ➔ ВПРАВО</text>
  </svg>`;
}

/** Крок 4: Пагорб — крутий схил підіймається вгору, вогонь біжить знизу */
function getHillPOV(): string {
  return `
  <svg class="survival-pov-svg" viewBox="0 0 960 520" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="p4-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#475569" />
        <stop offset="50%" stop-color="#94a3b8" />
        <stop offset="100%" stop-color="#fdba74" />
      </linearGradient>
      <linearGradient id="p4-hill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#47553b" />
        <stop offset="40%" stop-color="#36492d" />
        <stop offset="100%" stop-color="#283618" />
      </linearGradient>
      <linearGradient id="p4-slope-fire" x1="0" y1="1" x2="0.3" y2="0">
        <stop offset="0%" stop-color="rgba(239, 68, 68, 0.95)" />
        <stop offset="45%" stop-color="rgba(249, 115, 22, 0.75)" />
        <stop offset="85%" stop-color="rgba(254, 240, 138, 0.45)" />
        <stop offset="100%" stop-color="rgba(255, 255, 255, 0)" />
      </linearGradient>
      <filter id="p4-blur">
        <feGaussianBlur stdDeviation="6" />
      </filter>
    </defs>

    <!-- Небо -->
    <rect x="0" y="0" width="960" height="320" fill="url(#p4-sky)" />

    <!-- КРУТИЙ ПАГОРБ, ЩО ЗДІЙМАЄТЬСЯ ВГОРУ ПРАВОРУЧ -->
    <!-- Далека лінія хребта -->
    <path d="M120,280 Q450,140 960,60 L960,520 L0,520 L0,320 Z" fill="#1b2416" />
    <!-- Головне тіло крутого пагорба (+45м висоти) -->
    <path d="M160,330 Q520,160 960,80 L960,520 L0,520 L0,380 Z" fill="url(#p4-hill)" />

    <!-- Горизонтальні тераси / уступи схилу -->
    <path d="M280,330 Q580,210 960,140" stroke="#5a704e" stroke-width="4" fill="none" opacity="0.6" />
    <path d="M360,380 Q640,260 960,200" stroke="#5a704e" stroke-width="5" fill="none" opacity="0.6" />
    <path d="M460,430 Q700,310 960,260" stroke="#3b4d32" stroke-width="4" fill="none" opacity="0.7" />

    <!-- Скельні виходи на кручі -->
    <polygon points="680,180 740,150 760,190 690,210" fill="#64748b" />
    <polygon points="780,140 850,110 870,145 800,165" fill="#475569" />
    <polygon points="560,250 620,225 640,260 570,275" fill="#64748b" />

    <!-- ВОГОНЬ БІЖИТЬ ЗНИЗУ ВГОРУ ПО СХИЛУ (теплова конвекція) -->
    <path d="M380,480 Q650,280 940,100 L960,160 Q700,340 440,520 Z" fill="url(#p4-slope-fire)" />
    <!-- Язики полум'я, спрямовані на верхівку -->
    <g fill="#ea580c" opacity="0.85">
      <polygon points="460,460 520,380 500,470" />
      <polygon points="560,400 640,310 610,410" />
      <polygon points="660,340 750,240 710,350" />
      <polygon points="760,270 850,170 810,280" />
      <polygon points="860,200 930,110 900,210" />
    </g>

    <!-- Дим летить прямо вгору на верхівку пагорба -->
    <circle cx="890" cy="110" r="40" fill="#e2e8f0" opacity="0.55" filter="url(#p4-blur)" />
    <circle cx="830" cy="150" r="50" fill="#cbd5e1" opacity="0.45" filter="url(#p4-blur)" />

    <!-- БЕЗПЕЧНА СТЕЖКА ВБІК ПОПЕРЕК СХИЛУ (ЛІВОРУЧ) -->
    <path d="M480,520 Q280,460 0,460 L0,520 Z" fill="#8d745d" />
    <path d="M480,520 Q280,460 0,460" stroke="#baa48f" stroke-width="3" stroke-dasharray="8 6" fill="none" />

    <!-- Вказівні маркери -->
    <rect x="70" y="380" width="230" height="38" fill="rgba(24, 30, 27, 0.9)" rx="6" stroke="#4ade80" stroke-width="2" />
    <text x="85" y="404" font-family="monospace" font-size="13" font-weight="bold" fill="#86efac">⯬ БЕЗПЕЧНИЙ ОБХІД ВБІК</text>

    <rect x="680" y="50" width="220" height="38" fill="rgba(30, 20, 20, 0.9)" rx="6" stroke="#f87171" stroke-width="2" />
    <text x="695" y="74" font-family="monospace" font-size="13" font-weight="bold" fill="#fca5a5">⚠️ ПАСТКА: ВОГОНЬ УГОРУ</text>
  </svg>`;
}

/** Крок 5: Роздоріжжя — гола чорна оранка (безпечно) проти зелених соковитих кущів (пастка) */
function getPlowedFieldPOV(): string {
  return `
  <svg class="survival-pov-svg" viewBox="0 0 960 520" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="p5-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#78350f" />
        <stop offset="50%" stop-color="#b45309" />
        <stop offset="100%" stop-color="#f59e0b" />
      </linearGradient>
      <linearGradient id="p5-plowed" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#24140a" />
        <stop offset="100%" stop-color="#3d2314" />
      </linearGradient>
      <filter id="p5-blur">
        <feGaussianBlur stdDeviation="7" />
      </filter>
    </defs>

    <!-- Затягнуте димом тривожне небо -->
    <rect x="0" y="0" width="960" height="280" fill="url(#p5-sky)" />
    <!-- Дим попереду, де вогонь відрізав шлях -->
    <ellipse cx="480" cy="180" rx="360" ry="70" fill="#292524" opacity="0.8" filter="url(#p5-blur)" />
    <ellipse cx="480" cy="220" rx="280" ry="40" fill="#ea580c" opacity="0.65" filter="url(#p5-blur)" />

    <!-- Дорога по центру, заблокована стіною полум'я вдалині -->
    <polygon points="440,240 520,240 580,520 380,520" fill="#78604f" />
    <!-- Вогняний бар'єр попереду на дорозі -->
    <polygon points="400,240 480,180 560,240" fill="#facc15" />
    <polygon points="420,240 480,195 540,240" fill="#dc2626" />

    <!-- ЛІВА ЧАСТИНА: ГОЛА ОРАНКА (ЧОРНОЗЕМ БЕЗ ТРАВИНКИ) -->
    <polygon points="0,240 440,240 380,520 0,520" fill="url(#p5-plowed)" />
    <!-- Глибокі паралельні борозни оранки -->
    <g stroke="#1a0c05" stroke-width="4" opacity="0.85">
      <line x1="0" y1="270" x2="430" y2="255" />
      <line x1="0" y1="310" x2="415" y2="280" />
      <line x1="0" y1="360" x2="400" y2="315" />
      <line x1="0" y1="420" x2="385" y2="365" />
      <line x1="0" y1="480" x2="380" y2="430" />
    </g>
    <!-- Відблиски гребенів чорнозему -->
    <g stroke="#4a2e1c" stroke-width="2.5" opacity="0.6">
      <line x1="0" y1="266" x2="430" y2="251" />
      <line x1="0" y1="305" x2="415" y2="275" />
      <line x1="0" y1="354" x2="400" y2="309" />
      <line x1="0" y1="413" x2="385" y2="358" />
      <line x1="0" y1="472" x2="380" y2="422" />
    </g>

    <!-- ПРАВА ЧАСТИНА: ГУСТІ ЗЕЛЕНІ СОКОВИТІ КУЩІ (ПАСТКА) -->
    <polygon points="520,240 960,240 960,520 580,520" fill="#1b381e" />

    <!-- Густе листя і чагарники -->
    <g fill="#166534">
      <circle cx="560" cy="310" r="45" />
      <circle cx="630" cy="290" r="55" />
      <circle cx="710" cy="280" r="60" />
      <circle cx="800" cy="275" r="65" />
      <circle cx="900" cy="285" r="70" />
    </g>
    <g fill="#22c55e" opacity="0.75">
      <circle cx="580" cy="350" r="50" />
      <circle cx="660" cy="340" r="65" />
      <circle cx="760" cy="330" r="70" />
      <circle cx="860" cy="340" r="75" />
      <circle cx="940" cy="360" r="70" />
    </g>
    <g fill="#15803d">
      <circle cx="620" cy="420" r="65" />
      <circle cx="720" cy="410" r="75" />
      <circle cx="830" cy="400" r="85" />
      <circle cx="930" cy="420" r="80" />
    </g>

    <!-- Інформаційні плашки порівняння -->
    <!-- Ліва плашка: ОРАНКА -->
    <rect x="60" y="440" width="240" height="42" fill="rgba(24, 20, 16, 0.92)" rx="6" stroke="#a1887f" stroke-width="2" />
    <text x="75" y="466" font-family="monospace" font-size="13" font-weight="bold" fill="#d7ccc8">🚜 ГОЛА ОРАНКА (НЕ ГОРИТЬ)</text>

    <!-- Права плашка: КУЩІ -->
    <rect x="660" y="440" width="240" height="42" fill="rgba(20, 30, 22, 0.92)" rx="6" stroke="#4ade80" stroke-width="2" />
    <text x="675" y="466" font-family="monospace" font-size="13" font-weight="bold" fill="#86efac">🌿 ГУСТІ ЗЕЛЕНІ КУЩІ</text>
  </svg>`;
}

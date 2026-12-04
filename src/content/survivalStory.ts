export type SceneLocationKind = 'outdoor' | 'house' | 'corridor';

export interface SurvivalState {
  yardCleared: boolean;
  waterReserve: boolean;
  fuelRemoved: boolean;
  wetPerimeter: boolean;
  firebreakDug: boolean;
  windowsSealed: boolean;
  hasBackpack: boolean;
  utilitiesOff: boolean;
  safeClothes: boolean;
  crawledInSmoke: boolean;
  defendedYard: boolean;
  ranPerpendicular: boolean;
  crossedSlopeSafely: boolean;
  waitedSmokeLow: boolean;
  hidOnPlowedLand: boolean;
  walkedBurnedGround: boolean;
  dangerScore: number;
  smokeInjuries: number;
}

export function createInitialSurvivalState(): SurvivalState {
  return {
    yardCleared: false,
    waterReserve: false,
    fuelRemoved: false,
    wetPerimeter: false,
    firebreakDug: false,
    windowsSealed: false,
    hasBackpack: false,
    utilitiesOff: false,
    safeClothes: false,
    crawledInSmoke: false,
    defendedYard: false,
    ranPerpendicular: false,
    crossedSlopeSafely: false,
    waitedSmokeLow: false,
    hidOnPlowedLand: false,
    walkedBurnedGround: false,
    dangerScore: 0,
    smokeInjuries: 0,
  };
}

export interface StoryChoice {
  key: 'A' | 'B';
  text: string;
  apply: (state: SurvivalState) => void;
  fatalReason?: string;
}

export interface StoryStep {
  id: number;
  part: string;
  title: string;
  location: string;
  sceneType: SceneLocationKind;
  canSwitchLocation: boolean;
  timeLimitSec?: number;
  guideHint: string;
  nearHint: string;
  thoughts: string;
  visualDirection?: 'right' | 'up' | 'none';
  choices: [StoryChoice, StoryChoice];
}

export interface SurvivalEnding {
  id: 'ideal' | 'with_bag' | 'alive_empty' | 'injured' | 'lost';
  title: string;
  badge: string;
  tone: 'victory' | 'partial' | 'warning' | 'fail';
  text: string;
}

export interface SurvivalScenario {
  id: string;
  title: string;
  introTitle: string;
  introSubtitle: string;
  introPrompt: string;
  steps: StoryStep[];
  rulesIntro: string;
  rulesSections: {
    heading: string;
    items: string[];
  }[];
}

export interface MistakeFeedback {
  mistake: string;
  tip: string;
}

export function collectSurvivalFeedback(state: SurvivalState): MistakeFeedback[] {
  const list: MistakeFeedback[] = [];
  if (!state.yardCleared) {
    list.push({
      mistake: 'Не прибрали суху траву та гілля біля паркану',
      tip: 'Розчищайте сухостій по межі двору заздалегідь — він миттєво передає вогонь на паркан.',
    });
  }
  if (!state.waterReserve) {
    list.push({
      mistake: 'Не поповнили запас води в бочці',
      tip: 'Тримайте запас води біля двору, щоб збивати перші іскри ще до приходу фронту.',
    });
  }
  if (!state.fuelRemoved) {
    list.push({
      mistake: 'Залишили старі шини й солярку біля сараю',
      tip: 'Прибирайте пальне та легкозаймисті речі в погріб або на голу землю подалі від стін.',
    });
  }
  if (!state.wetPerimeter) {
    list.push({
      mistake: 'Не пролили водою смугу навколо хати та хліва',
      tip: 'Волога буферна зона біля дерев’яних стін затримує низове полум’я.',
    });
  }
  if (!state.firebreakDug) {
    list.push({
      mistake: 'Не обкопали межу городу',
      tip: 'Прокопана мінералізована смуга перериває шлях вогню із сухого поля.',
    });
  }
  if (!state.windowsSealed) {
    list.push({
      mistake: 'Не позакривали вікна, кватирки та вентиляцію',
      tip: 'Зачинені вікна не пускають дим та розпечені іскри всередину будинку.',
    });
  }
  if (!state.hasBackpack) {
    list.push({
      mistake: 'Не зібрали рюкзак із документами та водою',
      tip: 'Тримайте «тривожну валізу» (документи, гроші, телефон, воду) напоготові біля порога.',
    });
  }
  if (!state.utilitiesOff) {
    list.push({
      mistake: 'Не перекрили газ і не вимкнули електрику',
      tip: 'Вимкнені комунікації запобігають вибуху газу та короткому замиканню.',
    });
  }
  if (!state.safeClothes) {
    list.push({
      mistake: 'Залишилися в легкому синтетичному одязі',
      tip: 'Одягайте щільні натуральні тканини (бавовна, джинс), щоб уникнути опіків від іскор.',
    });
  }
  if (!state.crawledInSmoke) {
    list.push({
      mistake: 'Проскочили задимлений коридор на весь зріст',
      tip: 'У диму пригинайтеся до підлоги й дихайте через вологу тканину.',
    });
  }
  if (!state.waitedSmokeLow) {
    list.push({
      mistake: 'Побігли наосліп крізь хвилю густого диму',
      tip: 'Присядьте нижче до землі й перечекайте порив, дихаючи через вологу тканину.',
    });
  }
  return list;
}

export function evaluateSurvivalEnding(state: SurvivalState): SurvivalEnding {
  const prepCount =
    (state.yardCleared ? 1 : 0) +
    (state.waterReserve ? 1 : 0) +
    (state.fuelRemoved ? 1 : 0) +
    (state.wetPerimeter ? 1 : 0) +
    (state.firebreakDug ? 1 : 0);

  const houseSaved =
    state.fuelRemoved &&
    state.utilitiesOff &&
    prepCount >= 3 &&
    (state.windowsSealed || state.defendedYard);

  // Погана кінцівка: критична сума небезпечних помилок
  if (state.dangerScore >= 2 || (!state.hidOnPlowedLand && !state.walkedBurnedGround)) {
    return {
      id: 'lost',
      title: 'Вогонь виявився швидшим',
      badge: 'Кінцівка 5 · Трагедія',
      tone: 'fail',
      text: 'Стихія не пробачає паніки. Сильний вітер і суха спека розігнали полум’я швидше, ніж людина здатна бігти, а помилковий вибір укриття відрізав останній шлях до порятунку.',
    };
  }

  // Кінцівка 4: врятувався дивом, але сильно обпікся / надихався диму
  if (state.smokeInjuries >= 2 || state.dangerScore === 1) {
    return {
      id: 'injured',
      title: 'Врятувався дивом, але сильно обпікся / надихався диму',
      badge: 'Кінцівка 4 · Важкі травми',
      tone: 'warning',
      text: 'Ледве витягнув ноги... Горло дере, руки й плечі попечені, в голові гуде так, що світу не видно. Рятувальники одразу забрали в швидку. Ще б хвилина — і не вийшов би.',
    };
  }

  // Ідеальна кінцівка: і сам цілий, і хата стоїть
  if (houseSaved && state.hasBackpack) {
    return {
      id: 'ideal',
      title: 'І сам цілий, і хата стоїть',
      badge: 'Кінцівка 1 · Ідеальний порятунок',
      tone: 'victory',
      text: 'Ну слава Богу... Сам цілий, документи при собі, а коли дим розійшовся — аж відлягло: хата встояла! Вогонь вперся в розчищений двір, а пожежники встигли добити іскри біля тину. Недарма зранку спину гнув.',
    };
  }

  // Кінцівка 2: живий, з речами, але без хати
  if (state.hasBackpack) {
    return {
      id: 'with_bag',
      title: 'Живий, з речами, але без хати',
      badge: 'Кінцівка 2 · Документи врятовано',
      tone: 'partial',
      text: 'Вибрався... Документи, телефон і трохи грошей у рюкзаку, сам живий-здоровий. Але на місці хати й сараю — саме згарище. Важко дивитися, та головне, що є з чим починати спочатку.',
    };
  }

  // Кінцівка 3: живий, але в чому стояв
  return {
    id: 'alive_empty',
    title: 'Живий, але в чому стояв',
    badge: 'Кінцівка 3 · Без речей і хати',
    tone: 'partial',
    text: 'Фух, живий — і то вже щастя... Правда, лишився в тому, у чому з хати вискочив: ні документів, ні запасних речей, а від подвір’я одні головешки. Добре хоч рятувальники поруч — допоможуть.',
  };
}

export const SURVIVAL_SCENARIO: SurvivalScenario = {
  id: 'dry-wave',
  title: 'Суха хвиля',
  introTitle: 'Ти — фермер...',
  introSubtitle:
    'Сьогодні почалася «Суха хвиля» — третій тиждень без дощу. Кожен ваш крок на подвір’ї та під час відходу від вогню накопичує наслідки, які визначать одну з п’яти кінцівок.',
  introPrompt: 'Клікніть по екрану, щоб почати',
  steps: [
    // Частина 1. Спека і підготовка
    {
      id: 1,
      part: 'Частина 1 · Спека і підготовка',
      title: '1. Ранок на ґанку',
      location: '🏡 Ґанок і паркан подвір’я',
      sceneType: 'outdoor',
      canSwitchLocation: true,
      guideHint: 'Підійдіть до паркану з сухою травою або скористайтеся переходом у хату.',
      nearHint: 'Ви біля паркану! Натисніть [E], щоб вирішити, що робити зранку.',
      thoughts:
        '«Ну й пекло з самого ранку... Уже третій тиждень ні краплі дощу, трава хрустить під ногами, як сухарик. Біля паркану знову купа сухої трави та гілля назбиралась, ще й бочка біля хліва напівпорожня».',
      choices: [
        {
          key: 'A',
          text: 'Відтягнути суху траву та гілки подалі від паркану, а воду не чіпати — ще встигнеться.',
          apply: (s) => {
            s.yardCleared = true;
          },
        },
        {
          key: 'B',
          text: 'Натягати води з криниці, щоб бочка була повна, а траву вже якось іншим разом прибрати.',
          apply: (s) => {
            s.waterReserve = true;
          },
        },
      ],
    },
    {
      id: 2,
      part: 'Частина 1 · Спека і підготовка',
      title: '2. Старий непотріб біля сараю',
      location: '🏚️ За сараєм',
      sceneType: 'outdoor',
      canSwitchLocation: true,
      guideHint: 'Прямуйте за сарай до старих шин і каністри.',
      nearHint: 'Ви біля сараю! Натисніть [E], щоб розібратися з каністрою та шинами.',
      thoughts:
        '«Отам за сараєм лежать старі шини, каністра з соляркою і дошки. Сонце шкварить так, що аж повітря тремтить... Може, прибрати те все в погріб або подалі від стіни?»',
      choices: [
        {
          key: 'A',
          text: 'Перетягнути каністру й шини в погріб та на середину городу, де гола земля.',
          apply: (s) => {
            s.fuelRemoved = true;
          },
        },
        {
          key: 'B',
          text: 'Залишити як є, тільки накрити старим брезентом від сонця.',
          apply: (s) => {
            s.fuelRemoved = false;
          },
        },
      ],
    },
    {
      id: 3,
      part: 'Частина 1 · Спека і підготовка',
      title: '3. Полив чи економія',
      location: '💧 Периметр біля хати',
      sceneType: 'outdoor',
      canSwitchLocation: true,
      guideHint: 'Підійдіть до сухої трави вздовж стін хати.',
      nearHint: 'Ви біля стін хати! Натисніть [E], щоб вирішити питання з поливом.',
      thoughts:
        '«Земля біля самої хати пересохла в пил. Стіни дерев’яні, старі... Якщо полити траву й землю по периметру двору, то й вода піде, зате волога трохи потримається».',
      choices: [
        {
          key: 'A',
          text: 'Пролити водою смугу землі й трави навколо хати та хліва.',
          apply: (s) => {
            s.wetPerimeter = true;
          },
        },
        {
          key: 'B',
          text: 'Зекономити воду в криниці, бо в таку посуху вона й так на вагу золота.',
          apply: (s) => {
            s.wetPerimeter = false;
          },
        },
      ],
    },
    {
      id: 4,
      part: 'Частина 1 · Спека і підготовка',
      title: '4. Розмова з сусідом через тин',
      location: '🌾 Межа городу біля тину',
      sceneType: 'outdoor',
      canSwitchLocation: true,
      guideHint: 'Підійдіть до тину на краю городу.',
      nearHint: 'Ви біля тину! Натисніть [E], щоб вирішити, чи обкопувати межу.',
      thoughts:
        '«Сусід каже, що за посадкою хтось знову стерню палить, а вітер сьогодні крутить як скажений. Треба б прокопати хоч невелику межу за городом, поки воно далеко...»',
      choices: [
        {
          key: 'A',
          text: 'Взяти лопату й обкопати край городу, щоб відділити двір від сухого поля.',
          apply: (s) => {
            s.firebreakDug = true;
          },
        },
        {
          key: 'B',
          text: 'Не витрачати сили на спеці — піти в хату перечекати полудень, може, саме погасне.',
          apply: (s) => {
            s.firebreakDug = false;
          },
        },
      ],
    },

    // Частина 2. Перший дим і тривога
    {
      id: 5,
      part: 'Частина 2 · Перший дим і тривога',
      title: '5. Запах гару',
      location: '🌫️ Подвір’я (сивий дим за посадкою)',
      sceneType: 'outdoor',
      canSwitchLocation: true,
      timeLimitSec: 35,
      guideHint: 'Підійдіть до виходу з двору, щоб оцінити дим за лісосмугою.',
      nearHint: 'Дим уже видно над посадкою! Натисніть [E], щоб ухвалити рішення.',
      thoughts:
        '«Стоп... А то що за сивий стовп за лісосмугою піднявся? Через ту сухість і вітер воно там зараз за мить розженеться. Треба щось вирішувати, поки ще не приперло».',
      choices: [
        {
          key: 'A',
          text: 'Вийти на край вулиці подивитися, куди тягне дим і чи далеко вогонь.',
          apply: (s) => {
            s.windowsSealed = false;
          },
        },
        {
          key: 'B',
          text: 'Швидко позакривати всі вікна, кватирки, вентиляцію і прибрати з двору легкі речі.',
          apply: (s) => {
            s.windowsSealed = true;
          },
        },
      ],
    },
    {
      id: 6,
      part: 'Частина 2 · Перший дим і тривога',
      title: '6. Документи та цінні речі',
      location: '🏠 Хата (біля столу)',
      sceneType: 'house',
      canSwitchLocation: true,
      timeLimitSec: 35,
      guideHint: 'Ви в хаті. Підійдіть до столу з речами або визирніть на двір.',
      nearHint: 'Ви біля столу! Натисніть [E], щоб вирішити щодо рюкзака.',
      thoughts:
        '«Вітер посилився, дим уже не сивий, а густий. Якщо доведеться тікати з двору, то з чим? Потім у хату вже не вернешся...»',
      choices: [
        {
          key: 'A',
          text: 'Скласти в рюкзак документи, гроші, телефон, ліхтарик і пляшку води та поставити біля порога.',
          apply: (s) => {
            s.hasBackpack = true;
          },
        },
        {
          key: 'B',
          text: 'Не наводити паніку завчасно — піти ще раз глянути, чи не видно полум’я з городу.',
          apply: (s) => {
            s.hasBackpack = false;
          },
        },
      ],
    },
    {
      id: 7,
      part: 'Частина 2 · Перший дим і тривога',
      title: '7. Перевірка електрики й газу',
      location: '⚡ Хата (щиток і плита)',
      sceneType: 'house',
      canSwitchLocation: true,
      timeLimitSec: 30,
      guideHint: 'Підійдіть до печі та електричного щитка в хаті.',
      nearHint: 'Ви біля комунікацій! Натисніть [E], щоб вирішити щодо газу та світла.',
      thoughts:
        '«У хаті вже пахне димом, світло чогось мигнуло... Якщо вогонь підійде до проводів або балона в літній кухні, буде біда».',
      choices: [
        {
          key: 'A',
          text: 'Перекрити газ, вимкнути автомати на щитку і тільки тоді брати рюкзак.',
          apply: (s) => {
            s.utilitiesOff = true;
          },
        },
        {
          key: 'B',
          text: 'Не гаяти на це час — головне зараз контролювати двір.',
          apply: (s) => {
            s.utilitiesOff = false;
          },
        },
      ],
    },
    {
      id: 8,
      part: 'Частина 2 · Перший дим і тривога',
      title: '8. Вибір одягу перед виходом',
      location: '🪟 Хата (біля вікна)',
      sceneType: 'house',
      canSwitchLocation: true,
      timeLimitSec: 30,
      guideHint: 'Підійдіть до вікна в хаті — за ним уже видно заграву!',
      nearHint: 'Ви біля вікна! Натисніть [E], щоб обрати одяг перед виходом.',
      thoughts:
        '«Ну все, на горизонті вже видно заграву, попіл летить прямо на подвір’я! Треба вискакувати, тільки глянути, в чому я тут».',
      choices: [
        {
          key: 'A',
          text: 'Лишитися в легкій синтетичній футболці та шортах — у спеку в іншому спечешся.',
          apply: (s) => {
            s.safeClothes = false;
            s.smokeInjuries += 1;
          },
        },
        {
          key: 'B',
          text: 'Накинути старі щільні джинси, бавовняну сорочку з довгим рукавом і закрите взуття.',
          apply: (s) => {
            s.safeClothes = true;
          },
        },
      ],
    },

    // Частина 3. Вогонь підходить (повернення в хату заблоковане)
    {
      id: 9,
      part: 'Частина 3 · Вогонь підходить',
      title: '9. Задимлений коридор',
      location: '🚪 Сіни у диму (шлях назовні)',
      sceneType: 'corridor',
      canSwitchLocation: false,
      timeLimitSec: 25,
      guideHint: 'Коридор затягнуло димом! Прямуйте до вихідних дверей.',
      nearHint: 'Ви біля виходу з сіней! Натисніть [E], щоб обрати спосіб проходу.',
      thoughts:
        '«Йой, поки крутився, диму вже в сіни нагнало — хоч в око стрель! Горло дере, очі сльозяться, ще й рюкзак у руках...»',
      choices: [
        {
          key: 'A',
          text: 'Намочити рушник або сорочку, прикрити обличчя й пробиратися до дверей пригнувшись.',
          apply: (s) => {
            s.crawledInSmoke = true;
          },
        },
        {
          key: 'B',
          text: 'Затамувати подих і швидко проскочити на весь зріст, щоб не втрачати секунди.',
          apply: (s) => {
            s.crawledInSmoke = false;
            s.smokeInjuries += 1;
          },
        },
      ],
    },
    {
      id: 10,
      part: 'Частина 3 · Вогонь підходить',
      title: '10. Іскри на подвір’ї',
      location: '🔥 Подвір’я під іскрами',
      sceneType: 'outdoor',
      canSwitchLocation: false,
      timeLimitSec: 25,
      guideHint: 'Вибігли у двір — хата вже під загрозою! Підійдіть до воріт.',
      nearHint: 'Іскри летять на двір! Натисніть [E], щоб вирішити, чи збивати перші осередки.',
      thoughts:
        '«Вискочив! Вітер аж свистить, гарячі іскри летять через паркан прямо на суху траву й стріху хліва. Ще є пара хвилин, поки основний фронт не дійшов!»',
      choices: [
        {
          key: 'A',
          text: 'Схопити відро/шланг або лопату й збити перші осередки біля двору.',
          apply: (s) => {
            s.defendedYard = true;
            if (!s.waterReserve && !s.yardCleared && !s.firebreakDug) {
              s.smokeInjuries += 1;
            }
          },
        },
        {
          key: 'B',
          text: 'Не ризикувати біля будівель — одразу відходити з подвір’я подалі від диму.',
          apply: (s) => {
            s.defendedYard = false;
          },
        },
      ],
    },
    {
      id: 11,
      part: 'Частина 3 · Вогонь підходить',
      title: '11. Напрямок вітру на дорозі',
      location: '💨 Польова дорога (полум’я нахилене вправо)',
      sceneType: 'outdoor',
      canSwitchLocation: false,
      timeLimitSec: 25,
      visualDirection: 'right',
      guideHint: 'Прямуйте до перехрестя за двором, щоб оцінити рух вогню.',
      nearHint: 'Полум’я стелиться вправо! Натисніть [E], щоб обрати напрямок.',
      thoughts:
        '«Матінко рідна... Поле збоку вже палає стіною, а вітер жене полум’я вправо, аж трава лягає. Куди тепер — вліво чи рвонути вправо по дорозі, поки її ще не перекрило?»',
      choices: [
        {
          key: 'A',
          text: 'Побігти вправо вздовж дороги, щоб спробувати обігнати фронт вогню.',
          fatalReason:
            'За вітром вогонь рухається швидше за людину. Полум’я наздогнало вас на дорозі за лічені секунди.',
          apply: (s) => {
            s.ranPerpendicular = false;
            s.dangerScore += 1;
            s.smokeInjuries += 1;
          },
        },
        {
          key: 'B',
          text: 'Звернути вліво — перпендикулярно тому напрямку, куди гне вітер.',
          apply: (s) => {
            s.ranPerpendicular = true;
          },
        },
      ],
    },
    {
      id: 12,
      part: 'Частина 3 · Вогонь підходить',
      title: '12. Вибір шляху біля пагорба',
      location: '⛰️ Підніжжя крутого пагорба',
      sceneType: 'outdoor',
      canSwitchLocation: false,
      timeLimitSec: 25,
      visualDirection: 'up',
      guideHint: 'Підійдіть до підніжжя крутого схилу.',
      nearHint: 'Знизу підбирається вогонь! Натисніть [E], щоб обрати шлях біля пагорба.',
      thoughts:
        '«Фух, відірвався від основного фронту... Попереду крутий пагорб, а знизу по сухій траві до нього вже підбирається вогонь. Наверх ніби ближче до лісової дороги, але й убік можна обійти».',
      choices: [
        {
          key: 'A',
          text: 'Підійматися вгору по схилу — звідти краще видно, де рятувальники.',
          fatalReason:
            'На схилі гаряче повітря тягне полум’я вгору в рази швидше за людину. Вогонь перекрив вам шлях на вершину.',
          apply: (s) => {
            s.crossedSlopeSafely = false;
            s.dangerScore += 1;
            s.smokeInjuries += 1;
          },
        },
        {
          key: 'B',
          text: 'Іти вбік упоперек схилу, тримаючись одного рівня висоти.',
          apply: (s) => {
            s.crossedSlopeSafely = true;
          },
        },
      ],
    },
    {
      id: 13,
      part: 'Частина 3 · Вогонь підходить',
      title: '13. Дим на відкритому місці',
      location: '🌫️ Низина під хвилею диму',
      sceneType: 'outdoor',
      canSwitchLocation: false,
      timeLimitSec: 25,
      guideHint: 'Рухайтеся низиною до безпечної ділянки.',
      nearHint: 'Хвиля густого диму накриває низину! Натисніть [E], щоб діяти.',
      thoughts:
        '«Вітер знову крутнув, і тепер хвиля густого гарячого диму котиться прямо по низині! Очі ріже, дихати нічим».',
      choices: [
        {
          key: 'A',
          text: 'Присісти нижче до землі, дихати через вологу тканину й перечекати, поки порив знесе дим убік.',
          apply: (s) => {
            s.waitedSmokeLow = true;
          },
        },
        {
          key: 'B',
          text: 'Бігти вперед наосліп крізь дим, щоб швидше його перетнути.',
          apply: (s) => {
            s.waitedSmokeLow = false;
            s.smokeInjuries += 1;
          },
        },
      ],
    },
    {
      id: 14,
      part: 'Частина 3 · Вогонь підходить',
      title: '14. Останній рубіж у полі',
      location: '🚜 Розвилка: густі кущі та гола оранка',
      sceneType: 'outdoor',
      canSwitchLocation: false,
      timeLimitSec: 25,
      guideHint: 'Прямуйте до краю ораного поля.',
      nearHint: 'Шлях до посадки відрізано! Натисніть [E], щоб обрати укриття.',
      thoughts:
        '«Оце капець... Попереду вогонь відрізав стежку до посадки. Зліва — густі зелені кущі, прямо — гола орана земля без жодної травинки».',
      choices: [
        {
          key: 'A',
          text: 'Пірнути в густі зелені кущі — там хоч тінь і прохолодніше.',
          fatalReason:
            'Від теплового випромінювання густі кущі миттєво спалахнули, перетворившись на вогняну пастку.',
          apply: (s) => {
            s.hidOnPlowedLand = false;
            s.dangerScore += 2;
            s.smokeInjuries += 1;
          },
        },
        {
          key: 'B',
          text: 'Лягти плазом на голу оранку й накрити голову сорочкою або рюкзаком.',
          apply: (s) => {
            s.hidOnPlowedLand = true;
          },
        },
      ],
    },
    {
      id: 15,
      part: 'Частина 3 · Вогонь підходить',
      title: '15. Після проходження фронту',
      location: '🚒 Вигоріла смуга біля дороги',
      sceneType: 'outdoor',
      canSwitchLocation: false,
      guideHint: 'Фронт минув! Прямуйте у бік дороги, де видно проблиски пожежної машини.',
      nearHint: 'Видно сині проблиски рятувальників! Натисніть [E], щоб завершити шлях.',
      thoughts:
        '«Гуркіт стих, навколо все чорне, тліє земля і стелиться дим... Он там, за вигорілою смугою, вже видно сині проблиски пожежної машини».',
      choices: [
        {
          key: 'A',
          text: 'Рухатися по вже вигорілій землі в бік дороги та рятувальників, обходячи тліючі пні.',
          apply: (s) => {
            s.walkedBurnedGround = true;
          },
        },
        {
          key: 'B',
          text: 'Повернутися назад у бік двору навпростець через ще не вигорілі зарості, щоб швидше глянути, що з хатою.',
          fatalReason:
            'Незгорілі зарості спалахнули повторно від пориву вітру — повернення туди стало смертельною пасткою.',
          apply: (s) => {
            s.walkedBurnedGround = false;
            s.dangerScore += 1;
          },
        },
      ],
    },
  ],
  rulesIntro:
    'Тривала спека та посуха висушують траву, хвою й ґрунт, перетворюючи звичайну рослинність на легке пальне, а різкі шквали вітру миттєво роздувають навіть невелике займання у великий фронт.',
  rulesSections: [
    {
      heading: 'Що робити заздалегідь (профілактика):',
      items: [
        'не палити суху траву, стерню чи сміття;',
        'прибирати сухостій, гілля, шини та пальне подалі від будівель;',
        'тримати запас води біля двору та робити протипожежну смугу (окопувати межу ділянки);',
        'під час евакуації перекрити газ, вимкнути електрику, зачинити вікна й взяти заздалегідь зібрані документи.',
      ],
    },
    {
      heading: 'Як діяти під час пожежі:',
      items: [
        'одягати щільний одяг із натуральних тканин (бавовна, джинс), а не синтетику, яка плавиться;',
        'у диму триматися низько до землі та дихати через вологу тканину;',
        'не тікати за вітром — рухатися перпендикулярно до напрямку поширення вогню;',
        'не бігти вгору по схилу перед фронтом пожежі, бо гаряче повітря тягне вогонь нагору швидше за людину;',
        'не ховатися в густих кущах чи лісі — перечекати жар можна лише на голій землі (оранка, пісок, каміння) або виходити на вже вигорілу ділянку.',
      ],
    },
  ],
};

'use strict';
/* Languages. English is written in the code; Portuguese (Portugal) is applied after each render:
   every text node, placeholder, aria-label and title is looked up here (exact text first, then patterns).
   Skin lines (STR) have their own Portuguese copies below. The AI is told to answer in Portuguese. */

var LANGS = [['en', 'English'], ['pt', 'Português']];
function lang() { return (typeof S !== 'undefined' && S.settings && S.settings.lang) || 'en'; }
function locale() { return lang() === 'pt' ? 'pt-PT' : undefined; }

/* ---------- skin lines ---------- */
var STR_PT = {
  classic: {
    today: 'Hoje', plans: 'Planos', stats: 'Estatísticas',
    line: 'Hoje é o Plano {id}: {name}. Bora!', restLine: 'Dia de descanso. O Plano {id} fica para amanhã.',
    kicker: 'A seguir', start: 'BORA LÁ', notToday: 'Hoje não', undo: 'Afinal vou treinar (desfazer)',
    week: 'Esta semana', weekOf: '{n} de {t} treinos', nextUp: 'Depois: {list}',
    restTitle: 'Descanso', saveEx: 'GUARDAR {ex}', finish: 'TERMINAR TREINO', finishEarly: 'Terminar mais cedo',
    setOf: 'Série {n} de pelo menos {min}.', oneMore: '{n} séries feitas. Mais uma? Até {max}.', allDone: 'Séries todas feitas. Guarda!',
    deloadTitle: '{ex} está a custar', deloadBody: 'Falhaste as {lo}–{hi} reps com {kg} kg dois treinos seguidos.',
    deloadQ: 'E agora?', deloadA: 'Mais leve: {kg} kg', deloadAsub: '−12,5%, depois volta a subir', deloadB: 'Mais uma tentativa com {kg} kg', deloadBsub: 'Dia mau? Repete o mesmo peso', send: 'CONFIRMAR',
    statsTitle: 'Progresso', setsWeek: 'Séries por músculo esta semana', bw: 'Peso corporal', changes: 'Alterações recentes',
    coach: 'Treinador', ask: 'PERGUNTA AO TREINADOR', saved: 'Guardado', doneTitle: 'Treino guardado. Boa!'
  },
  mates: {
    today: 'Hoje', plans: 'Planos', stats: 'Estatísticas',
    line: 'O encontro de hoje é… Plano {id}: {name} ♥', restLine: 'Hoje não há encontro… O Plano {id} espera 🌙',
    kicker: 'O encontro de hoje é…', start: 'Ir ao encontro ♥', notToday: 'Hoje não', undo: 'Afinal mudei de ideias (desfazer)',
    week: 'Esta semana', weekOf: '{n} de {t} encontros', nextUp: 'NO PRÓXIMO EPISÓDIO… {list}',
    restTitle: 'Descanso… deixa a tensão crescer', saveEx: 'Guardar {ex} ♥', finish: 'TERMINAR O ENCONTRO ♥', finishEarly: 'Sair mais cedo',
    setOf: 'Não vás já! Série {n} de pelo menos {min}.', oneMore: 'Mais uma série? Vais na {n} de até {max}.', allDone: 'Química perfeita. Guarda ♥',
    deloadTitle: '💌 Uma mensagem tardia de {ex}', deloadBody: '"Combinámos {lo}–{hi} reps com {kg} kg… e por duas vezes não aconteceu. Podemos ir com calma?"',
    deloadQ: 'A tua resposta', deloadA: '"Está bem, {kg} kg ♥"', deloadAsub: '−12,5%, depois subimos juntos', deloadB: '"Mais uma oportunidade com {kg}"', deloadBsub: 'Dia mau? Tenta o mesmo peso', send: 'ENVIAR RESPOSTA ♥',
    statsTitle: 'Relatório de química', setsWeek: 'Séries por músculo esta semana', bw: 'Peso corporal', changes: 'Quem escolheu quem',
    coach: 'Treinador', ask: 'PERGUNTA AO CUPIDO', saved: 'Guardado', doneTitle: 'Que encontro. Até ao próximo episódio ♥'
  },
  kinetic: {
    today: 'Hoje', plans: 'Rotinas', stats: 'Progresso',
    kicker: 'A seguir', start: 'Começar sessão', notToday: 'Descansar hoje', undo: 'Afinal treino hoje',
    week: 'Objetivo semanal', weekOf: '{n} / {t} sessões', nextUp: 'Depois: {list}',
    restTitle: 'Descanso', saveEx: 'Guardar {ex}', finish: 'Terminar sessão', finishEarly: 'Terminar mais cedo',
    setOf: 'Série {n} de pelo menos {min}.', oneMore: '{n} séries registadas. Mais uma? Até {max}.', allDone: 'Séries todas registadas. Guarda.',
    deloadTitle: '{ex} estagnou', deloadBody: 'Abaixo das {lo}–{hi} reps com {kg} kg em dois treinos seguidos.',
    deloadQ: 'Próxima sessão', deloadA: 'Voltar a {kg} kg', deloadAsub: '−12,5%, depois volta a subir', deloadB: 'Repetir {kg} kg', deloadBsub: 'Dia mau? O mesmo peso outra vez', send: 'Confirmar',
    statsTitle: 'Progresso', setsWeek: 'Volume por músculo', bw: 'Peso corporal', changes: 'Alterações de carga',
    coach: 'Treinador', ask: 'Pergunta ao treinador', saved: 'Registado', doneTitle: 'Sessão registada.'
  },
  iron: {
    today: 'Hoje', plans: 'Planos', stats: 'Progresso',
    kicker: 'A seguir', start: 'Começar treino', notToday: 'Descansar', undo: 'Afinal treino hoje',
    saveEx: 'Guardar {ex}', finish: 'Terminar treino', send: 'Confirmar', ask: 'Pergunta ao treinador', doneTitle: 'Treino guardado.'
  },
  gold: {
    kicker: 'A seguir', start: 'Começar treino', notToday: 'Descansar', undo: 'Afinal treino hoje',
    saveEx: 'Guardar {ex}', finish: 'Terminar treino', send: 'Confirmar', ask: 'Pergunta ao treinador', doneTitle: 'Treino guardado.'
  }
};
STR_PT.haiku = STR_PT.gold;
STR_PT.bumper = STR_PT.gold;

/* ---------- exact text ---------- */
var PT = {
  /* navigation, common */
  'Today': 'Hoje', 'Library': 'Biblioteca', 'Plans': 'Planos', 'Stats': 'Estatísticas', 'Cast': 'Elenco', 'Routines': 'Rotinas', 'Progress': 'Progresso',
  'Settings': 'Definições', 'Back': 'Voltar', 'Close': 'Fechar', 'Cancel': 'Cancelar', 'Done': 'Feito', 'Save': 'Guardar', 'Delete': 'Apagar', 'Remove': 'Remover',
  'Add': 'Adicionar', 'Copy': 'Copiar', 'Copied': 'Copiado', 'Saved': 'Guardado', 'Logged': 'Registado', 'Confirm': 'Confirmar', 'Finish': 'Terminar', 'Erase': 'Apagar tudo',
  'Coach': 'Treinador', '💌 Coach': '💌 Treinador', 'ON': 'LIGADO', 'OFF': 'DESLIGADO', 'Less': 'Menos', 'More': 'Mais', 'Swap': 'Trocar', 'Rest': 'Descanso',
  'Plan': 'Plano', 'Set': 'Série', 'Myo': 'Myo', 'Myo-reps': 'Myo-reps', 'History': 'Histórico', 'Suggestions': 'Sugestões', 'Equipment': 'Equipamento',
  'Front': 'Frente', 'Trained': 'Treinado', 'No session': 'Sem sessão', 'trained today': 'treinado hoje', 'UP NEXT': 'A SEGUIR', '+ New': '+ Novo', 'New plan': 'Novo plano',
  'Light mode': 'Modo claro', 'OLED black mode': 'Modo preto OLED', 'Exercises': 'Exercícios', 'Note': 'Nota', 'Search exercises': 'Pesquisar exercícios',
  'Move up': 'Subir', 'Move down': 'Descer', 'Undo set': 'Desfazer série', 'Tick set': 'Marcar série', 'Exercises saved': 'Exercícios guardados',
  'Dates this week': 'Encontros esta semana', 'Skin': 'Tema', 'Backup data': 'Dados da cópia de segurança',

  /* today */
  'Continue workout ▸': 'Continuar treino ▸', 'Continue session ▸': 'Continuar sessão ▸', 'Ask the coach': 'Pergunta ao treinador',
  'This plan is empty. Add exercises under Plans.': 'Este plano está vazio. Adiciona exercícios em Planos.',
  'Trained in the last 48 h': 'Treinado nas últimas 48 h', 'ON TARGET': 'NO ALVO', 'Weekly sets in range': 'Séries semanais no intervalo',
  'Some sets, below target': 'Algumas séries, abaixo do alvo', 'NOT TRAINED': 'NÃO TREINADO', 'No sets this week': 'Sem séries esta semana',
  'Rest day. Recover well.': 'Dia de descanso. Recupera bem.', 'Ready to lift.': 'Pronto para treinar.', '3D ANATOMICAL ATLAS': 'ATLAS ANATÓMICO 3D',
  'Loading 3D model…': 'A carregar o modelo 3D…', 'Back to Today': 'Voltar a Hoje',

  /* workout */
  'Skip this exercise': 'Saltar este exercício', '+30s': '+30s', 'Skip': 'Saltar', 'Myo-reps done. Save it.': 'Myo-reps feitas. Guarda.',
  'You hit the top of the range last time: weight went up.': 'Chegaste ao topo do intervalo da última vez: o peso subiu.',
  'Lighter today. Build back up.': 'Mais leve hoje. Volta a subir.', 'Last time:': 'Da última vez:', 'clean reps with.': 'reps limpas.',
  'Turn on for a fast high-effort finish.': 'Liga para um final rápido e intenso.', 'SET': 'Nº', 'LAST': 'ÚLT.', 'KG': 'KG', 'REPS': 'REPS',
  'activation set': 'série de ativação', 'Activation set': 'Série de ativação', 'Add a note (seat height, how it felt…)': 'Adiciona uma nota (altura do banco, como correu…)',
  'Enter your reps first': 'Escreve as reps primeiro', 'Fewer than 3 reps: myo-reps done. Save it.': 'Menos de 3 reps: myo-reps feitas. Guarda.',
  'Nothing logged, nothing saved': 'Nada registado, nada guardado', 'Not in this plan any more.': 'Já não está neste plano.',
  'Weight step': 'Incremento de peso', 'Sets (min)': 'Séries (mín.)', 'Sets (max)': 'Séries (máx.)', 'Reps (low)': 'Reps (mín.)', 'Reps (high)': 'Reps (máx.)',
  'Next weight': 'Próximo peso', 'Swap for': 'Trocar por', 'Swap for another exercise': 'Trocar por outro exercício',
  'Swap is off because you already logged sets for it today.': 'Não dá para trocar porque já registaste séries deste exercício hoje.',
  'right away': 'de imediato', 'and update today\'s workout': 'e atualizam o treino de hoje', 'Remove from Plan': 'Remover do plano',
  'Done Tick set ✓': 'Feito, marcar série ✓', 'Tick set ✓': 'Marcar série ✓', 'Use this': 'Usar este',
  'Finish now?': 'Terminar agora?', 'Enter a weight in kg': 'Escreve um peso em kg',

  /* stats, volume */
  'Plan + optimize ›': 'Planear + otimizar ›', 'No sets logged this week yet. Finish a workout and they show up here.': 'Ainda não há séries esta semana. Termina um treino e aparecem aqui.',
  'Main muscle = 1 set, helpers = ½. ▲▼ = last week.': 'Músculo principal = 1 série, auxiliares = ½. ▲▼ = semana passada.',
  'Today\'s bodyweight in kg': 'Peso corporal de hoje em kg', 'Weight changes appear here after your workouts.': 'As mudanças de peso aparecem aqui depois dos treinos.',
  'Hit the top of the range: heavier next time': 'Topo do intervalo: mais pesado da próxima vez', 'Taking it lighter for a bit': 'Mais leve durante uns tempos',
  'One more try at this weight': 'Mais uma tentativa com este peso', 'Missed reps: same weight': 'Faltaram reps: mesmo peso', 'Same weight, more reps': 'Mesmo peso, mais reps',
  'Changed by the coach': 'Alterado pelo treinador', 'No workouts yet.': 'Ainda não há treinos.', 'Delete this workout': 'Apagar este treino',
  'Muscle volume': 'Volume muscular', 'muscles in range': 'músculos no intervalo', 'Add sets to exercises that train it under Plans.': 'Adiciona séries a exercícios que o treinam em Planos.',
  'Lower body': 'Parte inferior', 'Upper body': 'Parte superior', 'Delete this workout?': 'Apagar este treino?',
  'Its sets disappear from your stats. This can\'t be undone.': 'As séries desaparecem das estatísticas. Não dá para desfazer.',

  /* plans, library, exercise */
  'Paste a plan': 'Colar um plano', 'Plan name': 'Nome do plano', 'Rotation:': 'Rotação:', '→ repeat. ★ = next up.': '→ repete. ★ = o próximo.',
  'Sets min': 'Séries mín.', 'Sets max': 'Séries máx.', 'Reps low': 'Reps mín.', 'Reps high': 'Reps máx.', 'Next weight (kg)': 'Próximo peso (kg)',
  'Search exercise or muscle…': 'Pesquisar exercício ou músculo…', 'New exercise': 'Novo exercício', 'How to': 'Como fazer', 'Name': 'Nome',
  'Main muscle': 'Músculo principal', 'Helper muscles (½ set)': 'Músculos auxiliares (½ série)', 'Type': 'Tipo', 'Compound (longer rest)': 'Composto (mais descanso)',
  'Isolation': 'Isolamento', 'Weight step (kg)': 'Incremento de peso (kg)', 'How-to notes': 'Notas de execução', 'ADD EXERCISE': 'ADICIONAR EXERCÍCIO',
  'Last sessions': 'Últimas sessões', 'Not trained yet.': 'Ainda não treinado.', 'Delete exercise': 'Apagar exercício',
  'In a plan, so it can\'t be deleted. Remove it from your plans first.': 'Está num plano, por isso não pode ser apagado. Remove-o dos planos primeiro.',
  'Your logged workouts stay. The plan and its settings go.': 'Os treinos registados ficam. O plano e as definições dele são apagados.',
  'Give it a name': 'Dá-lhe um nome', 'Added by the coach. Set its muscles in the Library.': 'Adicionado pelo treinador. Define os músculos na Biblioteca.',
  'Added by the coach. Set its muscles in Settings › Exercise database.': 'Adicionado pelo treinador. Define os músculos em Definições › Base de dados de exercícios.',
  '+ Add exercise': '+ Adicionar exercício', 'Close list': 'Fechar lista', 'No exercise found.': 'Nenhum exercício encontrado.', 'Create a new exercise': 'Criar um exercício novo',
  'Exercise database': 'Base de dados de exercícios', 'Edit exercise database': 'Editar base de dados de exercícios', 'Back to Settings': 'Voltar às definições',
  'Edit names, muscles, equipment and how-to notes, or create and delete exercises.': 'Edita nomes, músculos, equipamento e notas de execução, ou cria e apaga exercícios.', '✓ In plan': '✓ No plano', 'No notes yet. Add them in Settings › Exercise database.': 'Ainda sem notas. Adiciona-as em Definições › Base de dados de exercícios.',
  'compound': 'composto', 'iso': 'isolamento',

  /* settings */
  'Look': 'Aspeto', 'Language': 'Idioma', 'The coach also answers in this language.': 'O treinador também responde neste idioma.', 'Animations': 'Animações', 'Pops, the 3D model spin and other motion.': 'Efeitos, a rotação do modelo 3D e outros movimentos.',
  '3D muscle model': 'Modelo muscular 3D', 'Turn off for the smoothest scrolling on slower phones.': 'Desliga para um scroll mais suave em telemóveis mais lentos.',
  'OLED black': 'Preto OLED', 'Pure black for OLED screens. Also on the moon button on Today.': 'Preto puro para ecrãs OLED. Também no botão da lua em Hoje.',
  'Training': 'Treino', 'Workouts per week': 'Treinos por semana', 'Rest, big lifts': 'Descanso, exercícios grandes', 'Rest, small lifts': 'Descanso, exercícios pequenos',
  'AI coach': 'Treinador IA', 'Pick any provider and model. Paste that provider\'s API key; the app handles its address and request format. Everything else works without a key.':
    'Escolhe qualquer fornecedor e modelo. Cola a chave API desse fornecedor; a app trata do endereço e do formato. Tudo o resto funciona sem chave.',
  'PROVIDER': 'FORNECEDOR', 'MODEL': 'MODELO', 'paste key': 'cola a chave', 'Test connection': 'Testar ligação',
  'Backup': 'Cópia de segurança', 'Your data lives only on this phone. Copy a backup before uninstalling or switching phones. API keys are left out, so you will need to add them again.': 'Os teus dados só existem neste telemóvel. Copia uma cópia de segurança antes de desinstalar ou mudar de telemóvel. As chaves API ficam de fora, por isso terás de as voltar a colocar.',
  'Show backup': 'Mostrar cópia', 'Restore': 'Restaurar', 'Erase everything': 'Apagar tudo', 'Erase everything?': 'Apagar tudo?',
  'All workouts, plans and settings on this phone are deleted. This can\'t be undone.': 'Todos os treinos, planos e definições deste telemóvel são apagados. Não dá para desfazer.',
  'Restore a backup': 'Restaurar uma cópia', 'Paste the backup text. This replaces everything on this phone.': 'Cola o texto da cópia. Isto substitui tudo neste telemóvel.',
  'Backup restored': 'Cópia restaurada', 'That doesn\'t look like a Swole Mates backup': 'Isso não parece uma cópia do Swole Mates',
  'Refresh list': 'Atualizar lista', 'AI provider': 'Fornecedor de IA', 'no model yet': 'ainda sem modelo', 'vaporwave desktop': 'ambiente vaporwave',
  'frosted glass · 3D': 'vidro fosco · 3D', 'bold cards · charts': 'cartões fortes · gráficos', '90s desktop · 4 colours': 'ambiente anos 90 · 4 cores', 'modern BeOS · 3 schemes': 'BeOS moderno · 3 esquemas', 'OpenRouter (all)': 'OpenRouter (todos)', 'Could not save on this phone': 'Não foi possível guardar neste telemóvel',

  /* coach */
  'Today\'s workout': 'Treino de hoje', 'Next session': 'Próxima sessão', 'My plan': 'O meu plano',
  'I\'m tired today': 'Estou cansado hoje', 'Only 20 min left': 'Só tenho 20 min', 'Something hurts': 'Dói-me qualquer coisa', 'Felt too easy': 'Foi fácil demais',
  'I\'ve stalled': 'Estagnei', 'Recovering badly': 'Estou a recuperar mal', 'Push me harder': 'Puxa mais por mim',
  'Is my volume right?': 'O meu volume está bem?', 'Shorter sessions': 'Sessões mais curtas', 'Bring up my weak points': 'Melhorar os pontos fracos',
  'USE TODAY': 'USAR HOJE', 'USING TODAY ✓': 'A USAR HOJE ✓', 'SET AS TARGET': 'DEFINIR COMO ALVO', 'TARGET SET ✓': 'ALVO DEFINIDO ✓', 'CHANGE PLAN': 'ALTERAR PLANO', 'PLAN CHANGED ✓': 'PLANO ALTERADO ✓',
  'COACH PICK': 'ESCOLHA DO TREINADOR', 'Or ask in your own words': 'Ou pergunta por palavras tuas', 'e.g. my left knee feels off': 'ex.: o joelho esquerdo não está bem',
  'Start a workout first': 'Começa um treino primeiro', 'Got a whole program? Paste it and the app sets it all up →': 'Tens um programa inteiro? Cola-o e a app configura tudo →',
  'The coach needs an AI provider and API key. Pick one in Settings (Gemini has a free tier).': 'O treinador precisa de um fornecedor de IA e de uma chave API. Escolhe um nas Definições (o Gemini tem uma opção grátis).',
  'Open Settings': 'Abrir Definições', 'The coach replied in a format the app couldn\'t read. Try again.': 'O treinador respondeu num formato que a app não consegue ler. Tenta outra vez.',
  'Couldn\'t apply that one. Change it by hand under Plans.': 'Não deu para aplicar essa. Altera à mão em Planos.',
  'Reading the answer': 'A ler a resposta', 'Contacting': 'A contactar', 'Waiting for the answer': 'À espera da resposta', 'Cancelled.': 'Cancelado.',
  'Pick another model in Settings.': 'Escolhe outro modelo nas Definições.',

  /* paste a plan */
  'Paste your whole program: every day, exercise, sets × reps, weights, rest, notes. Any language or format. The AI turns it into plans and sets up each exercise; you check the preview, then one tap saves it all.':
    'Cola o programa inteiro: todos os dias, exercícios, séries × reps, pesos, descanso, notas. Qualquer língua ou formato. A IA transforma-o em planos e configura cada exercício; vês a pré-visualização e um toque guarda tudo.',
  'Your program': 'O teu programa', 'Replace all my plans': 'Substituir todos os meus planos', 'Add / update by letter': 'Adicionar / atualizar por letra',
  'READ MY PROGRAM': 'LER O MEU PROGRAMA', 'READ AGAIN': 'LER OUTRA VEZ', 'READ ANOTHER PROGRAM': 'LER OUTRO PROGRAMA', 'APPLY ALL': 'APLICAR TUDO',
  'APPLIED ✓': 'APLICADO ✓', 'See my plans': 'Ver os meus planos', 'from your library': 'da tua biblioteca', 'new exercise': 'exercício novo',
  '✓ = from your library (keeps its history) · ＋ = new exercise, added to your database.': '✓ = da tua biblioteca (mantém o histórico) · ＋ = exercício novo, adicionado à tua base de dados.',
  'Your current plans will be replaced; workout history is kept.': 'Os planos atuais vão ser substituídos; o histórico de treinos fica.',
  'Plans with the same letter are replaced, others added.': 'Planos com a mesma letra são substituídos, os outros são adicionados.',
  'Paste your program first (days, exercises, sets and reps).': 'Cola o teu programa primeiro (dias, exercícios, séries e reps).',
  'No plans with exercises found in that JSON.': 'Não há planos com exercícios nesse JSON.',
  'Reading a pasted program needs an AI key. Add one in Settings (Gemini has a free tier).': 'Ler um programa colado precisa de uma chave de IA. Adiciona uma nas Definições (o Gemini tem uma opção grátis).',
  'The AI replied in a format the app couldn\'t read. Try again (or a different model in Settings).': 'A IA respondeu num formato que a app não consegue ler. Tenta outra vez (ou outro modelo nas Definições).',
  'Couldn\'t find any training days with exercises in that text.': 'Não encontrei dias de treino com exercícios nesse texto.',
  'Added from your pasted program.': 'Adicionado a partir do programa colado.',

  /* muscles */
  'Quads': 'Quadríceps', 'Hamstrings': 'Isquiotibiais', 'Glutes': 'Glúteos', 'Calves': 'Gémeos', 'Chest': 'Peito', 'Lats': 'Dorsais', 'Upper back': 'Parte superior das costas',
  'Front delts': 'Deltoide anterior', 'Side delts': 'Deltoide lateral', 'Rear delts': 'Deltoide posterior', 'Biceps': 'Bíceps', 'Triceps': 'Tríceps',
  'Traps': 'Trapézio', 'Lower back': 'Lombar', 'Abs': 'Abdominais',

  /* equipment */
  'Barbell / plates': 'Barra / discos', '1.25 kg plate each side': 'disco de 1,25 kg de cada lado', 'Dumbbells': 'Halteres', 'next dumbbell up': 'o halter seguinte',
  'Cable machine': 'Polia', 'next pin on the stack': 'o pino seguinte na pilha', 'Machine': 'Máquina', 'next pin / plate': 'o pino / disco seguinte',
  'Smith machine': 'Máquina Smith', 'Kettlebell': 'Kettlebell', 'next kettlebell': 'o kettlebell seguinte', 'Bodyweight (+ added)': 'Peso corporal (+ lastro)',
  'added weight, belt or vest': 'lastro, cinto ou colete', 'Band': 'Elástico', 'next band': 'o elástico seguinte', 'Bodyweight': 'Peso corporal',

  /* small labels */
  '+ plan': '+ plano', '+ set': '+ série', '− set': '− série', 'This week': 'Esta semana', 'SAVE': 'GUARDAR', 'EQUIPMENT': 'EQUIPAMENTO',
  'Heavier': 'Mais pesado', 'Lighter': 'Mais leve', 'Exercise to add': 'Exercício a adicionar', 'Plan for today': 'Plano de hoje', 'Main': 'Principal',
  'What to review': 'O que rever', 'What to do with your current plans': 'O que fazer com os planos atuais', 'today (kg)…': 'hoje (kg)…',
  'Camera': 'Câmara', 'Muscle': 'Músculo', 'RECOVERING': 'A RECUPERAR', 'BUILDING': 'A CONSTRUIR', 'yesterday': 'ontem',
  'Shoulders': 'Ombros', 'Core': 'Core', 'Pectoralis Major': 'Grande peitoral', 'Deltoids': 'Deltoides', 'Biceps Brachii': 'Bíceps braquial',
  'Triceps Brachii': 'Tríceps braquial', 'Rectus Abdominis & Obliques': 'Reto abdominal e oblíquos', 'Quadriceps Femoris': 'Quadríceps femoral',
  'Trapezius': 'Trapézio', 'Lats & Upper Back': 'Dorsais e parte superior das costas', 'Spinal Erectors': 'Eretores da coluna',
  'Gluteus Maximus & Medius': 'Glúteo máximo e médio', 'Calves': 'Gémeos',
  /* progression chips */
  'new': 'novo', 'hold': 'manter', 'lighter': 'mais leve', 'retry': 'repetir', 'coach': 'treinador', '+1 rep': '+1 rep',
  '👋 new': '👋 novo', '💬 hold': '💬 manter', '💔 slow it down': '💔 com calma', '🔁 retry': '🔁 repetir', '💌 coach': '💌 treinador',

  /* starter plans */
  'Push': 'Empurrar', 'Legs': 'Pernas', 'Pull': 'Puxar'
};

/* Built-in exercise names and cues (custom exercises keep the user's own words). */
var PT_EX = {
  'Bench press': 'Supino', 'Shoulder press': 'Press de ombros', 'Lateral raise': 'Elevação lateral', 'Triceps pushdown': 'Extensão de tríceps na polia',
  'Cable crunch': 'Crunch na polia', 'Hip thrust': 'Hip thrust', 'Back squat': 'Agachamento', 'Leg curl': 'Curl de pernas', 'Calf raise': 'Elevação de gémeos',
  'Lat pulldown': 'Puxada à frente', 'Seated row': 'Remada sentado', 'Romanian deadlift': 'Peso morto romeno', 'Hammer curl': 'Curl martelo',
  'Reverse fly': 'Aberturas invertidas', 'Leg press': 'Prensa de pernas', 'Leg extension': 'Cadeira extensora', 'Seated calf raise': 'Gémeos sentado',
  'Cable shrug': 'Encolhimentos na polia', 'Dips': 'Paralelas', 'Incline dumbbell press': 'Supino inclinado com halteres', 'Pull-up': 'Elevações',
  'Face pull': 'Face pull', 'Cable curl': 'Curl na polia', 'Overhead triceps extension': 'Extensão de tríceps acima da cabeça',
  'Shoulder blades pinned back, feet planted. Lower to mid-chest, press up and slightly back.': 'Omoplatas presas atrás, pés bem assentes. Desce até ao meio do peito, empurra para cima e ligeiramente para trás.',
  'Brace your abs, press straight up, finish with biceps by your ears.': 'Contrai o abdómen, empurra a direito para cima, acaba com os bíceps junto às orelhas.',
  'Lead with the elbows, stop at shoulder height, lower slowly.': 'Os cotovelos lideram, para à altura dos ombros, desce devagar.',
  'Elbows glued to your sides. Squeeze at the bottom.': 'Cotovelos colados ao corpo. Aperta em baixo.',
  'Curl your ribs toward your hips; hips stay still.': 'Enrola as costelas em direção à anca; a anca fica quieta.',
  'Chin tucked, ribs down, drive through the heels and pause at the top.': 'Queixo recolhido, costelas em baixo, empurra pelos calcanhares e pausa em cima.',
  'Brace, sit between your heels, knees track over toes, stand up tall.': 'Contrai, senta entre os calcanhares, joelhos alinhados com os pés, sobe bem direito.',
  'Hips pressed into the pad. Control the way back.': 'Anca encostada à almofada. Controla a volta.',
  'Full stretch at the bottom, pause, then all the way up.': 'Alongamento total em baixo, pausa, depois sobe até ao fim.',
  'Lean back slightly, pull elbows down to your ribs, chest up.': 'Inclina-te um pouco para trás, puxa os cotovelos até às costelas, peito para cima.',
  'Tall chest, pull to the belly, squeeze the shoulder blades.': 'Peito alto, puxa até à barriga, aperta as omoplatas.',
  'Soft knees, push hips back, bar close to the legs, flat back.': 'Joelhos ligeiramente fletidos, anca para trás, barra junto às pernas, costas direitas.',
  'Thumbs up, elbows still, no swinging.': 'Polegares para cima, cotovelos quietos, sem balanço.',
  'Slight bend in the elbows, sweep the arms wide and back.': 'Cotovelos ligeiramente fletidos, abre os braços para os lados e para trás.',
  'Feet shoulder-width, lower until hips start to tuck, push through mid-foot.': 'Pés à largura dos ombros, desce até a anca começar a enrolar, empurra pelo meio do pé.',
  'Pause at the top, lower under control.': 'Pausa em cima, desce com controlo.', 'Long pause in the stretch.': 'Pausa longa no alongamento.',
  'Shoulders straight up to the ears, hold a second.': 'Ombros a direito até às orelhas, segura um segundo.',
  'Lean forward a little, go down until a stretch in the chest.': 'Inclina-te um pouco para a frente, desce até sentires o peito a alongar.',
  'Bench at about 30°, lower to the upper chest.': 'Banco a cerca de 30°, desce até à parte de cima do peito.',
  'Start from a dead hang, chest to the bar.': 'Começa pendurado com os braços esticados, peito à barra.',
  'Pull the rope to your forehead, elbows high.': 'Puxa a corda até à testa, cotovelos altos.', 'Elbows still, squeeze at the top.': 'Cotovelos quietos, aperta em cima.',
  'Elbows point forward, full stretch behind the head.': 'Cotovelos para a frente, alongamento total atrás da cabeça.'
};
Object.keys(PT_EX).forEach(function (k) { PT[k] = PT_EX[k]; });

/* ---------- patterns (text with numbers or names inside) ---------- */
function ptx(s) { return lang() === 'pt' && Object.prototype.hasOwnProperty.call(PT, s) ? PT[s] : s; }
var PT_RE = [
  [/^(\d+) of (\d+) muscles in range$/, '$1 de $2 músculos no intervalo'],
  [/^([\d.]+) sets?$/, '$1 séries'], [/^(.+) \/ (\d+) sessions$/, '$1 / $2 sessões'], [/^\/ (\d+) sessions$/, '/ $1 sessões'],
  [/^(\d+) s \(auto\)$/, '$1 s (auto)'], [/^WK (\d+)$/, 'SEM $1'], [/^(\d+)d ago$/, 'há $1 dias'],
  [/^(.+)\. Used by − \/ \+, the wheel and progression\.$/, function (m, a) { return ptx(a) + '. Usado pelo − / +, pela roda e pela progressão.'; }],
  [/^(.*) ✓ unsaved$/, '$1 ✓ por guardar'],
  [/^(\d+) exercises? (?:is |are )?not saved yet\. Ticked sets still count\.$/, function (m, a) { return a + (a === '1' ? ' exercício ainda não está guardado' : ' exercícios ainda não estão guardados') + '. As séries marcadas contam na mesma.'; }],
  [/^Changes save to Plan ([A-Z0-9]+) right away and update today's workout\.$/, 'As alterações ficam logo no Plano $1 e atualizam o treino de hoje.'],
  [/^Changes save to Plan ([A-Z0-9]+) right away\.$/, 'As alterações ficam logo no Plano $1.'],
  [/^Model: (“.+”) by (.+)$/, 'Modelo: $1 de $2'],
  [/^Rotation: (.+) → repeat\. ★ = next up\.$/, 'Rotação: $1 → repete. ★ = o próximo.'],
  [/^(Tick|Undo) set (\d+)$/, function (m, a, b) { return (a === 'Tick' ? 'Marcar série ' : 'Desfazer série ') + b; }],
  [/^(Kg|Reps), set (\d+): (.+)\. Tap to change$/, '$1, série $2: $3. Toca para mudar'],
  [/^(Weight step|Next weight|Rest|Sets \(min\)|Sets \(max\)|Reps \(low\)|Reps \(high\)) (down|up)$/, function (m, a, b) { return ptx(a) + (b === 'up' ? ': mais' : ': menos'); }],
  [/^(.+): ([\d.]+) of ([\d.]+) sets a week$/, function (m, a, b, c) { return ptx(a) + ': ' + b + ' de ' + c + ' séries por semana'; }],
  [/^(.+): ([\d.]+) sets a week, target (.+)$/, function (m, a, b, c) { return ptx(a) + ': ' + b + ' séries por semana, alvo ' + c; }],
  [/^Add (.+) to Plan ([A-Z0-9]+)(.*)$/, function (m, a, b, c) { return 'Adiciona ' + ptx(a) + ' ao Plano ' + b + planFrag(c); }],
  [/^Plan ([A-Z0-9]+)$/, 'Plano $1'], [/^Make Plan ([A-Z0-9]+) next$/, 'Tornar o Plano $1 o próximo'], [/^Delete Plan ([A-Z0-9]+)\??$/, function (m, a) { return 'Apagar o Plano ' + a + (m.slice(-1) === '?' ? '?' : ''); }],
  [/^Add to Plan ([A-Z0-9]+)$/, 'Adicionar ao Plano $1'], [/^Added to Plan ([A-Z0-9]+)$/, 'Adicionado ao Plano $1'], [/^Remove from Plan ([A-Z0-9]+)$/, 'Remover do Plano $1'],
  [/^Changes save to Plan ([A-Z0-9]+)$/, 'As alterações ficam no Plano $1'], [/^It comes out of Plan ([A-Z0-9]+)\. Logged sets stay in your history\.$/, 'Sai do Plano $1. As séries registadas ficam no histórico.'],
  [/^Remove (.+) from Plan ([A-Z0-9]+)\?$/, function (m, a, b) { return 'Remover ' + ptx(a) + ' do Plano ' + b + '?'; }],
  [/^WEEK (\d+)$/, 'SEMANA $1'], [/^(.+) · WEEK (\d+)$/, '$1 · SEMANA $2'], [/^EP\.(\d+) READY$/, 'EP.$1 PRONTO'], [/^KINETIC WK (\d+)$/, 'KINETIC SEM $1'],
  [/^(\d+) sets$/, '$1 séries'], [/^(\d+) set$/, '$1 série'], [/^(.+) · Plan ([A-Z0-9]+) · (\d+) sets$/, '$1 · Plano $2 · $3 séries'],
  [/^([\d.,½]+) sets this week · target (.+)$/, '$1 séries esta semana · alvo $2'], [/^([\d.,½]+) sets a week, target (.+)$/, '$1 séries por semana, alvo $2'],
  [/^([\d.,½]+) sets a week$/, '$1 séries por semana'], [/^(\d+)\/(\d+) muscles in range$/, '$1/$2 músculos no intervalo'],
  [/^Planned sets per week from your plans × (\d+) workouts a week\. Target 10–20 \(aim 12\), less for traps, lower back and abs\. Main muscle 1 set, helpers ½\.$/,
    'Séries planeadas por semana a partir dos planos × $1 treinos por semana. Alvo 10–20 (ideal 12), menos para trapézio, lombar e abdominais. Músculo principal 1 série, auxiliares ½.'],
  [/^First time\. Pick a weight you can do (.+) clean reps with\.$/, 'Primeira vez. Escolhe um peso com que faças $1 reps limpas.'], [/^First time\. Pick a weight you can do$/, 'Primeira vez. Escolhe um peso com que faças'],
  [/^Activation set: (.+) reps, 1–2 short of failure\.$/, 'Série de ativação: $1 reps, a 1–2 da falha.'],
  [/^Mini-set (\d+): 3–5 reps after (\d+) ?s rest\. Stop when you get fewer than 3\.$/, 'Mini-série $1: 3–5 reps após $2 s de descanso. Para quando fizeres menos de 3.'],
  [/^Activation set, then mini-sets with (\d+) ?s rest\.$/, 'Série de ativação, depois mini-séries com $1 s de descanso.'],
  [/^Activation set \+ up to (\d+) mini-sets of 3–5 reps, (\d+) ?s rest\.$/, 'Série de ativação + até $1 mini-séries de 3–5 reps, $2 s de descanso.'],
  [/^Activation set \+ up to (\d+) mini-sets, (\d+) ?s rest\.$/, 'Série de ativação + até $1 mini-séries, $2 s de descanso.'],
  [/^Myo-reps \(activation set \+ (\d+) mini-sets\)$/, 'Myo-reps (série de ativação + $1 mini-séries)'],
  [/^Weight step(.*)\. Used by − \/ \+, the wheel and progression\.$/, function (m, a) { return 'Incremento de peso' + a + '. Usado pelo − / +, pela roda e pela progressão.'; }],
  [/^(\d+) exercises? not saved yet\. Ticked sets still count\.$/, '$1 exercício(s) ainda por guardar. As séries marcadas contam na mesma.'],
  [/^Swapped in (.+)$/, function (m, a) { return 'Trocado por ' + ptx(a); }],
  [/^Options for (.+)$/, function (m, a) { return 'Opções de ' + ptx(a); }], [/^How to do (.+)$/, function (m, a) { return 'Como fazer ' + ptx(a); }],
  [/^Myo-reps for (.+)$/, function (m, a) { return 'Myo-reps em ' + ptx(a); }],
  [/^Kg, (.+)\. Tap to change$/, 'Kg, $1. Toca para mudar'], [/^Reps, (.+)\. Tap to change$/, 'Reps, $1. Toca para mudar'],
  [/^Provider: (.+)\. Tap to change$/, 'Fornecedor: $1. Toca para mudar'], [/^Model: (.+)\. Tap to change$/, function (m, a) { return 'Modelo: ' + ptx(a) + '. Toca para mudar'; }],
  [/^Bodyweight over the last (\d+) weigh-ins$/, 'Peso corporal nas últimas $1 pesagens'],
  [/^Key saved \(…(.+)\)(.*)$/, function (m, a, b) { return 'Chave guardada (…' + a + ')' + b.replace(/(\d+) models/, '$1 modelos'); }],
  [/^Get a key: (.+)$/, function (m, a) { return 'Obter uma chave: ' + a; }],
  [/^Set (\d+) · (.+)$/, 'Série $1 · $2'], [/^Mini-set (\d+) · (.+)$/, 'Mini-série $1 · $2'], [/^Activation set · (.+)$/, 'Série de ativação · $1'],
  [/^(Replace )?(.+) API key$/, function (m, r, a) { return (r ? 'Substituir a chave API ' : 'Chave API ') + a; }],
  [/^When you ask the coach, your plans, recent sessions, notes and this week's sets go to (.+) with your key\. Nothing is sent otherwise\.$/,
    'Quando perguntas ao treinador, os teus planos, sessões recentes, notas e séries desta semana vão para $1 com a tua chave. Fora isso, nada é enviado.'],
  [/^Remove (.+) key$/, 'Remover a chave $1'], [/^Connected to (.+)$/, 'Ligado a $1'], [/^Paste your (.+) API key first\.$/, 'Cola primeiro a chave API $1.'],
  [/^Add your (.+) API key in Settings first\.$/, 'Adiciona primeiro a chave API $1 nas Definições.'],
  [/^Contacting (.+)$/, 'A contactar $1'], [/^(.+) is thinking$/, '$1 está a pensar'], [/^Cancelled after (\d+) ?s\.?$/, 'Cancelado após $1 s.'],
  [/^via (.+) · nothing changes until you tap Apply$/, 'via $1 · nada muda até tocares em Aplicar'],
  [/^(\d+) plans? · (\d+) exercises?(.*)$/, function (m, a, b, rest) {
    return a + (a === '1' ? ' plano · ' : ' planos · ') + b + (b === '1' ? ' exercício' : ' exercícios') +
      rest.replace(/(\d+) new to your library/, '$1 novo(s) na biblioteca').replace(/(\d+) days a week/, '$1 dias por semana');
  }],
  [/^(\d+) plans? saved · (\d+) new exercises?$/, '$1 plano(s) guardado(s) · $2 exercício(s) novo(s)'],
  [/^"(.+)": muscles unknown, set them in Settings › Exercise database\.$/, '"$1": músculos desconhecidos, define-os em Definições › Base de dados de exercícios.'],
  [/^(.+) · (compound|iso)$/, function (m, a, b) { return ptx(a) + ' · ' + (b === 'iso' ? 'isolamento' : 'composto'); }],
  /* AI errors (provider names stay as they are) */
  [/^Couldn't reach (.+) in (\d+) ?s\. Check your internet connection\.$/, 'Não foi possível contactar $1 em $2 s. Verifica a ligação à internet.'],
  [/^(.+) took longer than (\d+) ?s to answer\. Try again, or ask something shorter\.$/, '$1 demorou mais de $2 s a responder. Tenta outra vez, ou pergunta algo mais curto.'],
  [/^No connection to (.+)\. Check Wi-Fi or mobile data and try again\.$/, 'Sem ligação a $1. Verifica o Wi-Fi ou os dados móveis e tenta outra vez.'],
  [/^(.+) says this API key isn't valid\. Copy it again from (.+)$/, '$1 diz que esta chave API não é válida. Copia-a outra vez de $2'],
  [/^Your (.+) account has no credit left \((.+)\)\. Add credit or switch provider\.$/, 'A tua conta $1 não tem crédito ($2). Adiciona crédito ou muda de fornecedor.'],
  [/^The model "(.+)" isn't available for this key\.(.*)$/, function (m, a, b) { return 'O modelo "' + a + '" não está disponível para esta chave.' + (b ? ' ' + ptx(b.trim()) : ''); }],
  [/^This key isn't allowed to use that model \(403\)\. Check the key's project or plan at (.+)$/, 'Esta chave não pode usar esse modelo (403). Verifica o projeto ou plano da chave em $1'],
  [/^(.+) rate limit or free quota reached \(429\)\. Wait a minute and try again\.$/, '$1: limite de pedidos ou quota grátis atingida (429). Espera um minuto e tenta outra vez.'],
  [/^(.+) is overloaded right now \((.+)\)\. Try again in a moment\.$/, '$1 está sobrecarregado agora ($2). Tenta outra vez daqui a pouco.'],
  [/^(.+) isn't available in your region\.$/, '$1 não está disponível na tua região.'],
  [/^Couldn't read the model list from (.+)$/, 'Não foi possível ler a lista de modelos de $1'], [/^(.+) returned no chat models for this key\.$/, '$1 não devolveu modelos de chat para esta chave.'],
  [/^(.+) sent an empty answer \(it may have been blocked\)\. Try rephrasing\.$/, '$1 enviou uma resposta vazia (pode ter sido bloqueada). Tenta reformular.'],
  [/^(.+) Pick another model in Settings\.$/, function (m, a) { return trText(a) + ' Escolhe outro modelo nas Definições.'; }],
  /* last: generic "Open X" / "Remove X" */
  [/^Open (.+)$/, function (m, a) { return 'Abrir ' + ptx(a); }], [/^Remove (.+)$/, function (m, a) { return 'Remover ' + ptx(a); }]
];

/* ---------- apply ---------- */
function trText(s) {
  s = s == null ? "" : String(s);
  if (Object.prototype.hasOwnProperty.call(PT, s)) return PT[s];
  for (var i = 0; i < PT_RE.length; i++) {
    var r = PT_RE[i][0];
    if (r.test(s)) return s.replace(r, PT_RE[i][1]);
  }
  return fragments(s);
}
/* Last resort: plan references, starter plan names and muscle lists inside longer text. */
var PT_PLAN = { Push: 'Empurrar', Legs: 'Pernas', Pull: 'Puxar', PUSH: 'EMPURRAR', LEGS: 'PERNAS', PULL: 'PUXAR' };
function planFrag(s) {
  return s.replace(/\bPlan ([A-Z0-9]{1,3})\b/g, 'Plano $1').replace(/\bPLAN ([A-Z0-9]{1,3})\b/g, 'PLANO $1').replace(/, then /g, ', depois ')
    .replace(/([:·(] ?)(Push|Legs|Pull|PUSH|LEGS|PULL)\b/g, function (m, a, b) { return a + PT_PLAN[b]; });
}
function fragments(s) {
  var parts = s.split(/\s*([·•,])\s*/);
  var muscles = parts.filter(function (p, i) { return i % 2 === 0; });
  if (muscles.length > 1 && muscles.every(function (p) { return PT[p] && MUSCLES[p] !== undefined; }))
    return parts.map(function (p, i) { return i % 2 ? (p === ',' ? ', ' : ' ' + p + ' ') : PT[p]; }).join('');
  return /\b(Plan|PLAN) [A-Z0-9]|[:·(] ?(Push|Legs|Pull|PUSH|LEGS|PULL)\b/.test(s) ? planFrag(s) : s;
}
function ptAtlas(n) { return lang() !== 'pt' ? n : n === 'Back' ? 'Costas' : (PT[n] || n); }
function trDom(root) {
  if (lang() !== 'pt' || !root) return;
  var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: function (n) { var p = n.parentNode && n.parentNode.nodeName; return p === 'TEXTAREA' || p === 'SCRIPT' || p === 'STYLE' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; }
  }), n, todo = [];
  while ((n = w.nextNode())) todo.push(n);
  todo.forEach(function (t) {
    var raw = t.nodeValue, s = raw.replace(/\s+/g, ' ').trim();
    if (!s || !/[A-Za-z]/.test(s)) return;
    var o = trText(s);
    if (o !== s) t.nodeValue = raw.match(/^\s*/)[0] + o + raw.match(/\s*$/)[0];
  });
  ['placeholder', 'aria-label', 'title'].forEach(function (a) {
    root.querySelectorAll('[' + a + ']').forEach(function (el) {
      var s = el.getAttribute(a), o = s && trText(s.trim());
      if (o && o !== s.trim()) el.setAttribute(a, o);
    });
  });
}
/* Shown names: built-in exercises in Portuguese. */
function ptName(name) { return lang() === 'pt' && PT_EX[name] ? PT_EX[name] : name; }
/* Added to every AI request. */
function aiLangNote() {
  return lang() === 'pt' ? '\n\nLanguage: write every human-readable text (summary, labels, reasons, notes, new exercise names) in European Portuguese (Portugal). Keep JSON keys, ids and fixed values (like "weight", "compound", muscle names) exactly as specified.' : '';
}

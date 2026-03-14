import { useEffect, useState } from "react";
import "./index.css";
import { defaultTaskConfig } from "./defaultTasks";
import type { AnswerOption, AnswerOptionsTuple, MyyraConfig, QuestionDefinition, Submission, SubmissionAnswer, TaskDefinition } from "./types";

const STORAGE_PREFIX = "myyra";
const CONFIG_KEY = `${STORAGE_PREFIX}-config`;
const SUBMISSIONS_KEY = `${STORAGE_PREFIX}-submissions`;
const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

type AppRoute =
  | { kind: "home"; baseSegments: string[] }
  | { kind: "admin"; baseSegments: string[] }
  | { kind: "task"; baseSegments: string[]; taskNumber: number }
  | { kind: "drop"; baseSegments: string[]; taskNumber: number };

type TaskRun = {
  taskId: string;
  playerName: string;
  answers: SubmissionAnswer[];
  currentQuestionIndex: number;
  startedAt: number;
  completed: boolean;
  totalDurationMs: number | null;
};

type ConfigLoadState = {
  config: MyyraConfig;
  hasOverride: boolean;
};

type SubmissionLoadState = {
  submissions: Submission[];
  hasStoredSubmissions: boolean;
};

type DropResult = {
  playerName: string;
  wrongAnswers: number;
  totalDurationMs: number;
};

const initialConfigState = loadConfigState();
const initialSubmissionState = loadSubmissionState();

function cloneConfig(config: MyyraConfig): MyyraConfig {
  return JSON.parse(JSON.stringify(config)) as MyyraConfig;
}

function getDefaultConfig(): MyyraConfig {
  return cloneConfig(defaultTaskConfig);
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function createOptionsTuple(labels?: string[]): AnswerOptionsTuple {
  const optionA: AnswerOption = {
    id: makeId("option-a"),
    label: labels?.[0] ?? "Vaihtoehto A",
  };
  const optionB: AnswerOption = {
    id: makeId("option-b"),
    label: labels?.[1] ?? "Vaihtoehto B",
  };
  const optionC: AnswerOption = {
    id: makeId("option-c"),
    label: labels?.[2] ?? "Vaihtoehto C",
  };
  const optionD: AnswerOption = {
    id: makeId("option-d"),
    label: labels?.[3] ?? "Vaihtoehto D",
  };

  return [optionA, optionB, optionC, optionD];
}

function createQuestion(order: number): QuestionDefinition {
  const options = createOptionsTuple();

  return {
    id: makeId(`question-${order}`),
    prompt: `Uusi kysymys ${order}`,
    options,
    correctOptionId: options[0].id,
  };
}

function createTask(order: number): TaskDefinition {
  return {
    id: makeId(`task-${order}`),
    questions: [createQuestion(1)],
  };
}

function normalizeOption(rawOption: unknown, fallbackLabel: string, fallbackPrefix: string): AnswerOption {
  const optionRecord = asRecord(rawOption);
  const label = typeof optionRecord?.label === "string" ? optionRecord.label : fallbackLabel;
  const id = typeof optionRecord?.id === "string" && optionRecord.id.length > 0 ? optionRecord.id : makeId(fallbackPrefix);

  return { id, label };
}

function normalizeOptions(rawOptions: unknown): AnswerOptionsTuple {
  const optionList = Array.isArray(rawOptions) ? rawOptions : [];
  const optionA = normalizeOption(optionList[0], "Vaihtoehto A", "option-a");
  const optionB = normalizeOption(optionList[1], "Vaihtoehto B", "option-b");
  const optionC = normalizeOption(optionList[2], "Vaihtoehto C", "option-c");
  const optionD = normalizeOption(optionList[3], "Vaihtoehto D", "option-d");

  return [optionA, optionB, optionC, optionD];
}

function normalizeQuestion(rawQuestion: unknown, order: number): QuestionDefinition {
  const questionRecord = asRecord(rawQuestion);
  const options = normalizeOptions(questionRecord?.options);
  const prompt = typeof questionRecord?.prompt === "string" ? questionRecord.prompt : `Kysymys ${order}`;
  const id = typeof questionRecord?.id === "string" && questionRecord.id.length > 0 ? questionRecord.id : makeId(`question-${order}`);
  const storedCorrectOptionId = typeof questionRecord?.correctOptionId === "string" ? questionRecord.correctOptionId : "";
  const correctOptionId = options.some((option) => option.id === storedCorrectOptionId) ? storedCorrectOptionId : options[0].id;

  return {
    id,
    prompt,
    options,
    correctOptionId,
  };
}

function normalizeTask(rawTask: unknown, order: number): TaskDefinition {
  const taskRecord = asRecord(rawTask);
  const rawQuestions = Array.isArray(taskRecord?.questions) ? taskRecord.questions : [];
  const questions = rawQuestions.map((question, index) => normalizeQuestion(question, index + 1));

  return {
    id: typeof taskRecord?.id === "string" && taskRecord.id.length > 0 ? taskRecord.id : makeId(`task-${order}`),
    questions: questions.length > 0 ? questions : [createQuestion(1)],
  };
}

function normalizeConfig(rawConfig: unknown): MyyraConfig {
  const configRecord = asRecord(rawConfig);
  const rawTasks = Array.isArray(configRecord?.tasks) ? configRecord.tasks : [];
  const tasks = rawTasks.map((task, index) => normalizeTask(task, index + 1));

  return tasks.length > 0 ? { tasks } : getDefaultConfig();
}

function normalizeSubmission(rawSubmission: unknown): Submission | null {
  const submissionRecord = asRecord(rawSubmission);

  if (!submissionRecord) {
    return null;
  }

  const answers = Array.isArray(submissionRecord.answers)
    ? submissionRecord.answers
        .map((answer) => {
          const answerRecord = asRecord(answer);

          if (!answerRecord) {
            return null;
          }

          if (
            typeof answerRecord.questionId !== "string" ||
            typeof answerRecord.questionPrompt !== "string" ||
            typeof answerRecord.selectedOptionId !== "string" ||
            typeof answerRecord.selectedLabel !== "string" ||
            typeof answerRecord.correct !== "boolean"
          ) {
            return null;
          }

          return {
            questionId: answerRecord.questionId,
            questionPrompt: answerRecord.questionPrompt,
            selectedOptionId: answerRecord.selectedOptionId,
            selectedLabel: answerRecord.selectedLabel,
            correct: answerRecord.correct,
          } satisfies SubmissionAnswer;
        })
        .filter((answer): answer is SubmissionAnswer => answer !== null)
    : [];

  if (
    typeof submissionRecord.id !== "string" ||
    typeof submissionRecord.taskId !== "string" ||
    typeof submissionRecord.playerName !== "string" ||
    typeof submissionRecord.completedAt !== "string" ||
    typeof submissionRecord.totalDurationMs !== "number"
  ) {
    return null;
  }

  return {
    id: submissionRecord.id,
    taskId: submissionRecord.taskId,
    playerName: submissionRecord.playerName,
    completedAt: submissionRecord.completedAt,
    totalDurationMs: submissionRecord.totalDurationMs,
    answers,
  };
}

function loadConfigState(): ConfigLoadState {
  if (typeof window === "undefined") {
    return { config: getDefaultConfig(), hasOverride: false };
  }

  const storedValue = window.localStorage.getItem(CONFIG_KEY);

  if (!storedValue) {
    return { config: getDefaultConfig(), hasOverride: false };
  }

  try {
    const parsedValue = JSON.parse(storedValue);

    return {
      config: normalizeConfig(parsedValue),
      hasOverride: true,
    };
  } catch {
    return { config: getDefaultConfig(), hasOverride: false };
  }
}

function loadSubmissionState(): SubmissionLoadState {
  if (typeof window === "undefined") {
    return { submissions: [], hasStoredSubmissions: false };
  }

  const storedValue = window.localStorage.getItem(SUBMISSIONS_KEY);

  if (!storedValue) {
    return { submissions: [], hasStoredSubmissions: false };
  }

  try {
    const parsedValue = JSON.parse(storedValue);
    const submissions = Array.isArray(parsedValue)
      ? parsedValue.map((submission) => normalizeSubmission(submission)).filter((submission): submission is Submission => submission !== null)
      : [];

    return {
      submissions,
      hasStoredSubmissions: submissions.length > 0,
    };
  } catch {
    return { submissions: [], hasStoredSubmissions: false };
  }
}

function parseRoute(pathname: string): AppRoute {
  const segments = pathname.split("/").filter(Boolean);
  const lastSegment = segments.at(-1);
  const secondLastSegment = segments.at(-2);

  if (lastSegment === "admin") {
    return {
      kind: "admin",
      baseSegments: segments.slice(0, -1),
    };
  }

  if (secondLastSegment === "task" && lastSegment) {
    const taskNumber = Number.parseInt(lastSegment, 10);

    if (Number.isFinite(taskNumber) && taskNumber > 0) {
      return {
        kind: "task",
        baseSegments: segments.slice(0, -2),
        taskNumber,
      };
    }
  }

  if (secondLastSegment === "drop" && lastSegment) {
    const taskNumber = Number.parseInt(lastSegment, 10);

    if (Number.isFinite(taskNumber) && taskNumber > 0) {
      return {
        kind: "drop",
        baseSegments: segments.slice(0, -2),
        taskNumber,
      };
    }
  }

  return {
    kind: "home",
    baseSegments: segments,
  };
}

function buildRoutePath(baseSegments: string[], target: AppRoute["kind"], taskNumber?: number): string {
  if (target === "home") {
    return baseSegments.length > 0 ? `/${baseSegments.join("/")}/` : "/";
  }

  if (target === "admin") {
    return `/${[...baseSegments, "admin"].join("/")}`;
  }

  if ((target === "task" || target === "drop") && taskNumber) {
    return `/${[...baseSegments, target, String(taskNumber)].join("/")}`;
  }

  return "/";
}

function getTaskByNumber(config: MyyraConfig, taskNumber: number): TaskDefinition | null {
  return config.tasks[taskNumber - 1] ?? null;
}

function formatDuration(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function clearMyyraStorage(): void {
  if (typeof window === "undefined") {
    return;
  }

  const keysToClear = Object.keys(window.localStorage).filter((key) => key.startsWith(STORAGE_PREFIX));

  for (const key of keysToClear) {
    window.localStorage.removeItem(key);
  }
}

function getDropResult(submissions: Submission[], taskId: string): DropResult | null {
  const taskSubmissions = submissions.filter((submission) => submission.taskId === taskId);

  if (taskSubmissions.length === 0) {
    return null;
  }

  const sorted = [...taskSubmissions].sort((left, right) => {
    const wrongAnswerDifference =
      right.answers.filter((answer) => !answer.correct).length - left.answers.filter((answer) => !answer.correct).length;

    if (wrongAnswerDifference !== 0) {
      return wrongAnswerDifference;
    }

    return right.totalDurationMs - left.totalDurationMs;
  });

  const slowestLoser = sorted[0];

  if (!slowestLoser) {
    return null;
  }

  return {
    playerName: slowestLoser.playerName,
    wrongAnswers: slowestLoser.answers.filter((answer) => !answer.correct).length,
    totalDurationMs: slowestLoser.totalDurationMs,
  };
}

function updateTask(config: MyyraConfig, taskId: string, updater: (task: TaskDefinition) => TaskDefinition): MyyraConfig {
  return {
    tasks: config.tasks.map((task) => (task.id === taskId ? updater(task) : task)),
  };
}

function getQuestionResponses(submissions: Submission[], taskId: string, questionId: string) {
  return submissions
    .filter((submission) => submission.taskId === taskId)
    .flatMap((submission) => {
      const answer = submission.answers.find((item) => item.questionId === questionId);

      if (!answer) {
        return [];
      }

      return [
        {
          submissionId: submission.id,
          playerName: submission.playerName,
          selectedLabel: answer.selectedLabel,
          correct: answer.correct,
          totalDurationMs: submission.totalDurationMs,
          completedAt: submission.completedAt,
        },
      ];
    });
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));
  const [config, setConfig] = useState<MyyraConfig>(initialConfigState.config);
  const [hasConfigOverride, setHasConfigOverride] = useState(initialConfigState.hasOverride);
  const [submissions, setSubmissions] = useState<Submission[]>(initialSubmissionState.submissions);
  const [hasStoredSubmissions, setHasStoredSubmissions] = useState(initialSubmissionState.hasStoredSubmissions);
  const [taskRun, setTaskRun] = useState<TaskRun | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  useEffect(() => {
    if (!hasConfigOverride) {
      return;
    }

    window.localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  }, [config, hasConfigOverride]);

  useEffect(() => {
    if (!hasStoredSubmissions) {
      return;
    }

    window.localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(submissions));
  }, [hasStoredSubmissions, submissions]);

  useEffect(() => {
    const currentTaskId = route.kind === "task" ? getTaskByNumber(config, route.taskNumber)?.id ?? null : null;

    setTaskRun((currentRun) => {
      if (!currentTaskId) {
        return null;
      }

      return currentRun?.taskId === currentTaskId ? currentRun : null;
    });
    setNameDraft("");
    setElapsedMs(0);
  }, [config, route]);

  useEffect(() => {
    if (!taskRun || taskRun.completed) {
      return;
    }

    const updateElapsed = () => {
      setElapsedMs(Date.now() - taskRun.startedAt);
    };

    updateElapsed();
    const intervalId = window.setInterval(updateElapsed, 100);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [taskRun]);

  function navigate(target: AppRoute["kind"], taskNumber?: number) {
    const nextPath = buildRoutePath(route.baseSegments, target, taskNumber);
    window.history.pushState({}, "", nextPath);
    setRoute(parseRoute(window.location.pathname));
  }

  function updateConfigWithOverride(updater: (currentConfig: MyyraConfig) => MyyraConfig) {
    setHasConfigOverride(true);
    setConfig((currentConfig) => updater(currentConfig));
  }

  function resetEverything() {
    const confirmed = window.confirm("Tyhjennetaanko kaikki Myyra-tiedot ja palautetaanko oletustehtavat?");

    if (!confirmed) {
      return;
    }

    clearMyyraStorage();
    setConfig(getDefaultConfig());
    setHasConfigOverride(false);
    setSubmissions([]);
    setHasStoredSubmissions(false);
    setTaskRun(null);
    setNameDraft("");
    setElapsedMs(0);
    navigate("home");
  }

  function clearAnswers() {
    const confirmed = window.confirm("Tyhjennetaanko kaikki tallennetut vastaukset?");

    if (!confirmed) {
      return;
    }

    window.localStorage.removeItem(SUBMISSIONS_KEY);
    setSubmissions([]);
    setHasStoredSubmissions(false);
  }

  function startTask(task: TaskDefinition) {
    const trimmedName = nameDraft.trim();

    if (!trimmedName) {
      return;
    }

    setTaskRun({
      taskId: task.id,
      playerName: trimmedName,
      answers: [],
      currentQuestionIndex: 0,
      startedAt: Date.now(),
      completed: false,
      totalDurationMs: null,
    });
    setElapsedMs(0);
  }

  function answerQuestion(task: TaskDefinition, optionId: string) {
    if (!taskRun || taskRun.completed) {
      return;
    }

    const currentQuestion = task.questions[taskRun.currentQuestionIndex];

    if (!currentQuestion) {
      return;
    }

    const selectedOption = currentQuestion.options.find((option) => option.id === optionId);

    if (!selectedOption) {
      return;
    }

    const nextAnswer: SubmissionAnswer = {
      questionId: currentQuestion.id,
      questionPrompt: currentQuestion.prompt,
      selectedOptionId: selectedOption.id,
      selectedLabel: selectedOption.label,
      correct: selectedOption.id === currentQuestion.correctOptionId,
    };
    const nextAnswers = [...taskRun.answers, nextAnswer];
    const isLastQuestion = taskRun.currentQuestionIndex >= task.questions.length - 1;

    if (isLastQuestion) {
      const totalDurationMs = Date.now() - taskRun.startedAt;
      const nextSubmission: Submission = {
        id: makeId("submission"),
        taskId: task.id,
        playerName: taskRun.playerName,
        completedAt: new Date().toISOString(),
        totalDurationMs,
        answers: nextAnswers,
      };

      setHasStoredSubmissions(true);
      setSubmissions((currentSubmissions) => [...currentSubmissions, nextSubmission]);
      setTaskRun({
        ...taskRun,
        answers: nextAnswers,
        completed: true,
        totalDurationMs,
      });
      setElapsedMs(totalDurationMs);
      return;
    }

    setTaskRun({
      ...taskRun,
      answers: nextAnswers,
      currentQuestionIndex: taskRun.currentQuestionIndex + 1,
    });
  }

  const appFrame = "relative min-h-screen overflow-hidden px-4 py-6 text-white sm:px-6 lg:px-10";
  const activeTask = route.kind === "task" ? getTaskByNumber(config, route.taskNumber) : null;
  const activeDropTask = route.kind === "drop" ? getTaskByNumber(config, route.taskNumber) : null;

  return (
    <main className={appFrame}>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="orb orb-left" />
        <div className="orb orb-right" />
        <div className="orb orb-bottom" />
      </div>

      {route.kind === "home" && (
        <HomeScreen
          taskCount={config.tasks.length}
          onOpenTask={(taskNumber) => navigate("task", taskNumber)}
          onOpenDrop={(taskNumber) => navigate("drop", taskNumber)}
        />
      )}

      {route.kind === "task" && (
        <TaskScreen
          task={activeTask}
          taskNumber={route.taskNumber}
          nameDraft={nameDraft}
          taskRun={taskRun}
          elapsedMs={elapsedMs}
          onNameChange={setNameDraft}
          onStart={startTask}
          onAnswer={answerQuestion}
          onHome={() => navigate("home")}
        />
      )}

      {route.kind === "drop" && (
        <DropScreen
          task={activeDropTask}
          taskNumber={route.taskNumber}
          result={activeDropTask ? getDropResult(submissions, activeDropTask.id) : null}
          onBack={() => navigate("home")}
        />
      )}

      {route.kind === "admin" && (
        <AdminScreen
          config={config}
          submissions={submissions}
          onBack={() => navigate("home")}
          onClearAnswers={clearAnswers}
          onResetEverything={resetEverything}
          onConfigChange={updateConfigWithOverride}
        />
      )}
    </main>
  );
}

type HomeScreenProps = {
  taskCount: number;
  onOpenTask: (taskNumber: number) => void;
  onOpenDrop: (taskNumber: number) => void;
};

function HomeScreen({ taskCount, onOpenTask, onOpenDrop }: HomeScreenProps) {
  return (
    <section className="relative z-10 mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-6xl flex-col justify-center">
      <div className="mx-auto mb-10 text-center">
        <p className="mb-4 text-sm font-semibold tracking-[0.45em] text-white/70 uppercase">Synttarien salainen peli</p>
        <h1 className="brand-word text-6xl text-white sm:text-7xl lg:text-8xl">Myyrä</h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-white/80 sm:text-lg">
          Valitse tehtava, vastaa nopeasti ja pidä nappia pohjassa kolme sekuntia, jos haluat paljastaa kuka tipahtaa.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: taskCount }, (_, index) => (
          <TaskCard
            key={index + 1}
            taskNumber={index + 1}
            onOpenTask={onOpenTask}
            onOpenDrop={onOpenDrop}
          />
        ))}
      </div>
    </section>
  );
}

type TaskCardProps = {
  taskNumber: number;
  onOpenTask: (taskNumber: number) => void;
  onOpenDrop: (taskNumber: number) => void;
};

function TaskCard({ taskNumber, onOpenTask, onOpenDrop }: TaskCardProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!holding) {
      setProgress(0);
      return;
    }

    const startedAt = Date.now();
    const intervalId = window.setInterval(() => {
      const nextProgress = Math.min((Date.now() - startedAt) / 3000, 1);
      setProgress(nextProgress);
    }, 40);

    const timeoutId = window.setTimeout(() => {
      setHolding(false);
      setProgress(1);
      onOpenDrop(taskNumber);
    }, 3000);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [holding, onOpenDrop, taskNumber]);

  function cancelHold() {
    setHolding(false);
  }

  return (
    <button
      type="button"
      className="task-tile group relative min-h-64 overflow-hidden rounded-[2rem] p-6 text-left shadow-[0_30px_80px_rgba(15,12,41,0.35)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_30px_100px_rgba(15,12,41,0.45)]"
      onClick={() => {
        if (progress >= 1) {
          setProgress(0);
          return;
        }

        onOpenTask(taskNumber);
      }}
      onPointerDown={() => setHolding(true)}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
    >
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 bg-white/20 transition-all duration-75"
        style={{ height: `${progress * 100}%` }}
      />
      <div className="relative z-10 flex h-full flex-col justify-between">
        <div className="flex items-center justify-between text-sm font-semibold tracking-[0.25em] text-white/75 uppercase">
          <span>Tehtava</span>
          <span>{String(taskNumber).padStart(2, "0")}</span>
        </div>
        <div className="space-y-4">
          <p className="text-6xl font-black tracking-tight text-white sm:text-7xl">{taskNumber}</p>
          <p className="max-w-xs text-sm leading-6 text-white/80">
            Napauta avataksesi kysymykset. Pida pohjassa paljastaaksesi kuka tippuu.
          </p>
        </div>
      </div>
    </button>
  );
}

type TaskScreenProps = {
  task: TaskDefinition | null;
  taskNumber: number;
  nameDraft: string;
  taskRun: TaskRun | null;
  elapsedMs: number;
  onNameChange: (value: string) => void;
  onStart: (task: TaskDefinition) => void;
  onAnswer: (task: TaskDefinition, optionId: string) => void;
  onHome: () => void;
};

function TaskScreen({ task, taskNumber, nameDraft, taskRun, elapsedMs, onNameChange, onStart, onAnswer, onHome }: TaskScreenProps) {
  if (!task) {
    return (
      <FallbackCard
        title={`Tehtava #${taskNumber} ei loytynyt`}
        description="Tama tehtava on poistettu tai sen numero muuttui adminissa."
        actionLabel="Takaisin etusivulle"
        onAction={onHome}
      />
    );
  }

  const activeQuestion = !taskRun || taskRun.completed ? null : task.questions[taskRun.currentQuestionIndex] ?? null;
  const progressLabel = taskRun ? `${Math.min(taskRun.currentQuestionIndex + 1, task.questions.length)} / ${task.questions.length}` : `0 / ${task.questions.length}`;
  const timerValue = taskRun?.completed && taskRun.totalDurationMs !== null ? taskRun.totalDurationMs : elapsedMs;

  if (!taskRun) {
    return (
      <section className="relative z-10 mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-4xl items-center justify-center">
        <div className="feature-panel w-full max-w-3xl p-8 sm:p-12">
          <p className="text-sm font-semibold tracking-[0.4em] text-white/70 uppercase">Tehtava #{taskNumber}</p>
          <h2 className="mt-4 text-4xl font-black tracking-tight text-white sm:text-5xl">Valmis pieneen Myyra-koitokseen?</h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-white/75 sm:text-lg">
            Kirjoita nimesi ja paina aloitusta. Ajastin kaynnistyy heti, kun kysymykset alkavat.
          </p>
          <label className="mt-10 block">
            <span className="mb-3 block text-sm font-semibold tracking-[0.2em] text-white/70 uppercase">Nimi</span>
            <input
              value={nameDraft}
              onChange={(event) => onNameChange(event.target.value)}
              className="w-full rounded-[1.6rem] border border-white/20 bg-white/90 px-5 py-4 text-lg font-semibold text-slate-900 outline-none transition focus:border-rose-400 focus:ring-4 focus:ring-rose-300/40"
              placeholder="Kirjoita nimesi"
              maxLength={32}
            />
          </label>
          <div className="mt-8 flex flex-col gap-4 sm:flex-row">
            <button
              type="button"
              className="glow-button inline-flex items-center justify-center rounded-[1.4rem] px-8 py-4 text-lg font-black text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => onStart(task)}
              disabled={nameDraft.trim().length === 0}
            >
              Aloita
            </button>
            <button
              type="button"
              className="rounded-[1.4rem] border border-white/20 bg-white/10 px-8 py-4 text-base font-semibold text-white transition hover:bg-white/15"
              onClick={onHome}
            >
              Takaisin
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (taskRun.completed) {
    return (
      <section className="relative z-10 mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-4xl items-center justify-center">
        <div className="feature-panel w-full max-w-3xl p-8 text-center sm:p-12">
          <p className="text-sm font-semibold tracking-[0.4em] text-white/70 uppercase">Tehtava #{taskNumber} valmis</p>
          <h2 className="mt-5 text-4xl font-black tracking-tight text-white sm:text-5xl">
            Kiitos vastauksesta, {taskRun.playerName}
          </h2>
          <p className="mt-4 text-lg text-white/80">Aikasi: {formatDuration(timerValue)}</p>
          <button
            type="button"
            className="glow-button mt-8 inline-flex items-center justify-center rounded-[1.4rem] px-8 py-4 text-lg font-black text-slate-950"
            onClick={onHome}
          >
            Takaisin etusivulle
          </button>
        </div>
      </section>
    );
  }

  if (!activeQuestion) {
    return (
      <FallbackCard
        title="Kysymysta ei loytynyt"
        description="Tehtavan rakenne muuttui kesken pelin."
        actionLabel="Takaisin etusivulle"
        onAction={onHome}
      />
    );
  }

  return (
    <section className="relative z-10 mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-5xl flex-col justify-center">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-[0.35em] text-white/65 uppercase">Tehtava #{taskNumber}</p>
          <p className="mt-2 text-base font-semibold text-white/80">{progressLabel}</p>
        </div>
        <div className="timer-pill">{formatDuration(timerValue)}</div>
      </div>

      <div className="feature-panel p-7 sm:p-10">
        <h2 className="max-w-3xl text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
          {activeQuestion.prompt}
        </h2>

        <div className="mt-8 grid gap-4">
          {activeQuestion.options.map((option, index) => (
            <button
              key={option.id}
              type="button"
              className="answer-card flex items-center gap-4 rounded-[1.6rem] px-5 py-5 text-left text-white transition hover:-translate-y-0.5 hover:border-white/35"
              onClick={() => onAnswer(task, option.id)}
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-xl font-black">
                {OPTION_LETTERS[index]}
              </span>
              <span className="text-lg font-bold leading-7 sm:text-xl">{option.label}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

type DropScreenProps = {
  task: TaskDefinition | null;
  taskNumber: number;
  result: DropResult | null;
  onBack: () => void;
};

function DropScreen({ task, taskNumber, result, onBack }: DropScreenProps) {
  const [canReveal, setCanReveal] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setCanReveal(false);
    setRevealed(false);

    const timeoutId = window.setTimeout(() => {
      setCanReveal(true);
    }, 2000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [taskNumber]);

  if (!task) {
    return (
      <FallbackCard
        title={`Tehtava #${taskNumber} ei loytynyt`}
        description="Paljastusta ei voi tehda, koska tehtava puuttuu."
        actionLabel="Takaisin etusivulle"
        onAction={onBack}
      />
    );
  }

  return (
    <section className="relative z-10 mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-5xl flex-col items-center justify-center text-center">
      <div className="dramatic-panel w-full max-w-4xl rounded-[2.6rem] px-6 py-12 sm:px-10 sm:py-16">
        <p className="text-sm font-semibold tracking-[0.55em] text-white/55 uppercase">Ratkaisuhetki</p>
        <h2 className="mt-5 text-4xl font-black leading-tight tracking-tight text-white sm:text-6xl">
          Kuka tippuu tehtavassa #{taskNumber}?
        </h2>

        {!revealed && (
          <div className="mt-10">
            <div className={`transition duration-1000 ${canReveal ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}>
              <button
                type="button"
                className="reveal-button inline-flex items-center justify-center rounded-[999px] px-10 py-5 text-2xl font-black text-slate-950"
                onClick={() => setRevealed(true)}
                disabled={!canReveal}
              >
                Paljasta
              </button>
            </div>
          </div>
        )}

        {revealed && result && (
          <div className="mt-12 space-y-4">
            <p className="text-base font-semibold tracking-[0.35em] text-amber-200 uppercase">Tehtavan myyra?</p>
            <p className="text-5xl font-black tracking-tight text-white sm:text-7xl">{result.playerName}</p>
            <p className="mx-auto max-w-2xl text-lg leading-8 text-white/80">
              Vaariin meni {result.wrongAnswers} kysymysta. Tasatilanteessa ratkaisi hitaampi kokonaisaika:
              {" "}
              {formatDuration(result.totalDurationMs)}.
            </p>
          </div>
        )}

        {revealed && !result && (
          <div className="mt-12 space-y-4">
            <p className="text-4xl font-black tracking-tight text-white sm:text-5xl">Ei viela vastauksia</p>
            <p className="mx-auto max-w-xl text-lg leading-8 text-white/80">Anna ensin jonkun suorittaa tehtava, niin paljastus toimii.</p>
          </div>
        )}

        <button
          type="button"
          className="mt-12 rounded-[999px] border border-white/20 bg-white/10 px-8 py-4 text-base font-semibold text-white transition hover:bg-white/15"
          onClick={onBack}
        >
          Takaisin etusivulle
        </button>
      </div>
    </section>
  );
}

type AdminScreenProps = {
  config: MyyraConfig;
  submissions: Submission[];
  onBack: () => void;
  onClearAnswers: () => void;
  onResetEverything: () => void;
  onConfigChange: (updater: (config: MyyraConfig) => MyyraConfig) => void;
};

function AdminScreen({ config, submissions, onBack, onClearAnswers, onResetEverything, onConfigChange }: AdminScreenProps) {
  const totalQuestionCount = config.tasks.reduce((sum, task) => sum + task.questions.length, 0);

  function addTask() {
    onConfigChange((currentConfig) => ({
      tasks: [...currentConfig.tasks, createTask(currentConfig.tasks.length + 1)],
    }));
  }

  function removeTask(taskId: string) {
    onConfigChange((currentConfig) => {
      if (currentConfig.tasks.length <= 1) {
        return currentConfig;
      }

      return {
        tasks: currentConfig.tasks.filter((task) => task.id !== taskId),
      };
    });
  }

  function addQuestion(taskId: string) {
    onConfigChange((currentConfig) =>
      updateTask(currentConfig, taskId, (task) => ({
        ...task,
        questions: [...task.questions, createQuestion(task.questions.length + 1)],
      })),
    );
  }

  function removeQuestion(taskId: string, questionId: string) {
    onConfigChange((currentConfig) =>
      updateTask(currentConfig, taskId, (task) => {
        if (task.questions.length <= 1) {
          return task;
        }

        return {
          ...task,
          questions: task.questions.filter((question) => question.id !== questionId),
        };
      }),
    );
  }

  function updateQuestionPrompt(taskId: string, questionId: string, prompt: string) {
    onConfigChange((currentConfig) =>
      updateTask(currentConfig, taskId, (task) => ({
        ...task,
        questions: task.questions.map((question) => (question.id === questionId ? { ...question, prompt } : question)),
      })),
    );
  }

  function updateOptionLabel(taskId: string, questionId: string, optionId: string, label: string) {
    onConfigChange((currentConfig) =>
      updateTask(currentConfig, taskId, (task) => ({
        ...task,
        questions: task.questions.map((question) => {
          if (question.id !== questionId) {
            return question;
          }

          return {
            ...question,
            options: question.options.map((option) => (option.id === optionId ? { ...option, label } : option)) as AnswerOptionsTuple,
          };
        }),
      })),
    );
  }

  function updateCorrectAnswer(taskId: string, questionId: string, optionId: string) {
    onConfigChange((currentConfig) =>
      updateTask(currentConfig, taskId, (task) => ({
        ...task,
        questions: task.questions.map((question) =>
          question.id === questionId ? { ...question, correctOptionId: optionId } : question,
        ),
      })),
    );
  }

  return (
    <section className="relative z-10 mx-auto w-full max-w-7xl py-4">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-semibold tracking-[0.45em] text-white/65 uppercase">Admin</p>
          <h1 className="mt-3 text-4xl font-black tracking-tight text-white sm:text-5xl">Muokkaa tehtavia ja tarkista vastaukset</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-white/75 sm:text-lg">
            Kaikki tallennetaan selaimen localStorageen avaimilla, joissa on myyra-etuliite. Muokkaukset ohittavat
            oletusasetukset heti.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button type="button" className="glow-button rounded-[999px] px-6 py-3 text-base font-black text-slate-950" onClick={addTask}>
            Lisaa tehtava
          </button>
          <button type="button" className="rounded-[999px] border border-white/20 bg-white/10 px-6 py-3 text-base font-semibold text-white transition hover:bg-white/15" onClick={onClearAnswers}>
            Tyhjenna vastaukset
          </button>
          <button type="button" className="rounded-[999px] border border-rose-300/40 bg-rose-500/15 px-6 py-3 text-base font-semibold text-rose-50 transition hover:bg-rose-500/25" onClick={onResetEverything}>
            Resetoi kaikki
          </button>
          <button type="button" className="rounded-[999px] border border-white/20 bg-white/10 px-6 py-3 text-base font-semibold text-white transition hover:bg-white/15" onClick={onBack}>
            Takaisin
          </button>
        </div>
      </div>

      <div className="mb-8 grid gap-4 md:grid-cols-3">
        <SummaryCard label="Tehtavia" value={String(config.tasks.length)} />
        <SummaryCard label="Kysymyksia" value={String(totalQuestionCount)} />
        <SummaryCard label="Vastauksia" value={String(submissions.length)} />
      </div>

      <div className="grid gap-6">
        {config.tasks.map((task, taskIndex) => (
          <article key={task.id} className="feature-panel p-6 sm:p-8">
            <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm font-semibold tracking-[0.35em] text-white/60 uppercase">Tehtava #{taskIndex + 1}</p>
                <p className="mt-2 text-base text-white/75">{task.questions.length} kysymysta</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button type="button" className="rounded-[999px] border border-white/20 bg-white/10 px-5 py-2 text-sm font-semibold text-white transition hover:bg-white/15" onClick={() => addQuestion(task.id)}>
                  Lisaa kysymys
                </button>
                <button type="button" className="rounded-[999px] border border-rose-300/40 bg-rose-500/15 px-5 py-2 text-sm font-semibold text-rose-50 transition hover:bg-rose-500/25" onClick={() => removeTask(task.id)} disabled={config.tasks.length <= 1}>
                  Poista tehtava
                </button>
              </div>
            </div>

            <div className="grid gap-6">
              {task.questions.map((question, questionIndex) => {
                const responses = getQuestionResponses(submissions, task.id, question.id);

                return (
                  <div key={question.id} className="rounded-[2rem] border border-white/12 bg-slate-950/30 p-5 sm:p-6">
                    <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <p className="text-sm font-semibold tracking-[0.28em] text-white/60 uppercase">
                        Kysymys {questionIndex + 1}
                      </p>
                      <button
                        type="button"
                        className="rounded-[999px] border border-white/15 bg-white/8 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/12"
                        onClick={() => removeQuestion(task.id, question.id)}
                        disabled={task.questions.length <= 1}
                      >
                        Poista kysymys
                      </button>
                    </div>

                    <label className="block">
                      <span className="mb-2 block text-sm font-semibold tracking-[0.2em] text-white/60 uppercase">Kysymys</span>
                      <textarea
                        value={question.prompt}
                        onChange={(event) => updateQuestionPrompt(task.id, question.id, event.target.value)}
                        rows={2}
                        className="w-full rounded-[1.4rem] border border-white/15 bg-white/95 px-4 py-3 text-base font-semibold text-slate-950 outline-none transition focus:border-rose-400 focus:ring-4 focus:ring-rose-300/40"
                      />
                    </label>

                    <div className="mt-5 grid gap-3">
                      {question.options.map((option, optionIndex) => (
                        <label
                          key={option.id}
                          className="flex flex-col gap-3 rounded-[1.5rem] border border-white/12 bg-white/6 p-4 sm:flex-row sm:items-center"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/12 text-lg font-black text-white">
                            {OPTION_LETTERS[optionIndex]}
                          </span>
                          <input
                            value={option.label}
                            onChange={(event) => updateOptionLabel(task.id, question.id, option.id, event.target.value)}
                            className="min-w-0 flex-1 rounded-[1.2rem] border border-white/15 bg-white/95 px-4 py-3 text-base font-semibold text-slate-950 outline-none transition focus:border-rose-400 focus:ring-4 focus:ring-rose-300/40"
                          />
                          <span className="inline-flex items-center gap-3 rounded-[999px] border border-white/15 bg-white/8 px-4 py-2 text-sm font-semibold text-white">
                            <input
                              type="radio"
                              name={`correct-${question.id}`}
                              checked={question.correctOptionId === option.id}
                              onChange={() => updateCorrectAnswer(task.id, question.id, option.id)}
                              className="h-4 w-4 accent-rose-500"
                            />
                            Oikea
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="mt-6 rounded-[1.6rem] border border-white/12 bg-slate-950/35 p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm font-semibold tracking-[0.24em] text-white/60 uppercase">Tallennetut vastaukset</p>
                        <p className="text-sm font-semibold text-white/55">{responses.length} kpl</p>
                      </div>

                      {responses.length > 0 ? (
                        <div className="grid gap-3">
                          {responses.map((response) => (
                            <div
                              key={response.submissionId}
                              className="flex flex-col gap-2 rounded-[1.3rem] border border-white/10 bg-white/6 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div>
                                <p className="text-base font-bold text-white">{response.playerName}</p>
                                <p className="text-sm text-white/70">
                                  Vastasi: {response.selectedLabel} • {new Date(response.completedAt).toLocaleString("fi-FI")}
                                </p>
                              </div>
                              <div className="flex items-center gap-3">
                                <span
                                  className={`rounded-[999px] px-3 py-1 text-sm font-black ${
                                    response.correct ? "bg-emerald-400/20 text-emerald-100" : "bg-rose-400/20 text-rose-100"
                                  }`}
                                >
                                  {response.correct ? "Oikein" : "Vaarin"}
                                </span>
                                <span className="text-sm font-semibold text-white/70">{formatDuration(response.totalDurationMs)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm leading-6 text-white/65">Tahan kysymykseen ei ole viela tallennettu vastauksia.</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

type SummaryCardProps = {
  label: string;
  value: string;
};

function SummaryCard({ label, value }: SummaryCardProps) {
  return (
    <div className="feature-panel p-5">
      <p className="text-sm font-semibold tracking-[0.28em] text-white/60 uppercase">{label}</p>
      <p className="mt-3 text-4xl font-black tracking-tight text-white">{value}</p>
    </div>
  );
}

type FallbackCardProps = {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
};

function FallbackCard({ title, description, actionLabel, onAction }: FallbackCardProps) {
  return (
    <section className="relative z-10 mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-4xl items-center justify-center">
      <div className="feature-panel w-full max-w-3xl p-8 text-center sm:p-12">
        <h2 className="text-4xl font-black tracking-tight text-white sm:text-5xl">{title}</h2>
        <p className="mx-auto mt-4 max-w-xl text-lg leading-8 text-white/75">{description}</p>
        <button
          type="button"
          className="glow-button mt-8 inline-flex items-center justify-center rounded-[1.4rem] px-8 py-4 text-lg font-black text-slate-950"
          onClick={onAction}
        >
          {actionLabel}
        </button>
      </div>
    </section>
  );
}

export default App;

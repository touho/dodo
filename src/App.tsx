import { useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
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
            typeof answerRecord.selectedLabel !== "string"
          ) {
            return null;
          }

          return {
            questionId: answerRecord.questionId,
            questionPrompt: answerRecord.questionPrompt,
            selectedOptionId: answerRecord.selectedOptionId,
            selectedLabel: answerRecord.selectedLabel,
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
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatSubmissionTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString("fi-FI", {
    hour: "2-digit",
    minute: "2-digit",
  });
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

function getSubmissionAnswerCorrect(task: TaskDefinition, answer: SubmissionAnswer): boolean {
  const question = task.questions.find((item) => item.id === answer.questionId);

  return question?.correctOptionId === answer.selectedOptionId;
}

function countCorrectAnswers(task: TaskDefinition, submission: Submission): number {
  return submission.answers.filter((answer) => getSubmissionAnswerCorrect(task, answer)).length;
}

function countWrongAnswers(task: TaskDefinition, submission: Submission): number {
  return submission.answers.filter((answer) => !getSubmissionAnswerCorrect(task, answer)).length;
}

function getLosingSubmission(task: TaskDefinition, submissions: Submission[]): Submission | null {
  if (submissions.length === 0) {
    return null;
  }

  const sorted = [...submissions].sort((left, right) => {
    const wrongAnswerDifference = countWrongAnswers(task, right) - countWrongAnswers(task, left);

    if (wrongAnswerDifference !== 0) {
      return wrongAnswerDifference;
    }

    return right.totalDurationMs - left.totalDurationMs;
  });

  return sorted[0] ?? null;
}

function getDropResult(task: TaskDefinition, submissions: Submission[]): DropResult | null {
  const taskSubmissions = submissions.filter((submission) => submission.taskId === task.id);
  const slowestLoser = getLosingSubmission(task, taskSubmissions);

  if (!slowestLoser) {
    return null;
  }

  return {
    playerName: slowestLoser.playerName,
    wrongAnswers: countWrongAnswers(task, slowestLoser),
    totalDurationMs: slowestLoser.totalDurationMs,
  };
}

function updateTask(config: MyyraConfig, taskId: string, updater: (task: TaskDefinition) => TaskDefinition): MyyraConfig {
  return {
    tasks: config.tasks.map((task) => (task.id === taskId ? updater(task) : task)),
  };
}

function moveItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) {
    return items;
  }

  const nextItems = [...items];
  const [movedItem] = nextItems.splice(fromIndex, 1);

  if (movedItem === undefined) {
    return items;
  }

  nextItems.splice(toIndex, 0, movedItem);
  return nextItems;
}

function getTaskSubmissions(submissions: Submission[], taskId: string) {
  return submissions
    .filter((submission) => submission.taskId === taskId)
    .sort((left, right) => new Date(right.completedAt).getTime() - new Date(left.completedAt).getTime());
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
    const confirmed = window.confirm("Tyhjennetaanko kaikki Dodo-tiedot ja palautetaanko oletustehtavat?");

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
          onOpenAdmin={() => navigate("admin")}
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
          result={activeDropTask ? getDropResult(activeDropTask, submissions) : null}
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
  onOpenAdmin: () => void;
};

function HomeScreen({ taskCount, onOpenTask, onOpenDrop, onOpenAdmin }: HomeScreenProps) {
  const [adminTransitionActive, setAdminTransitionActive] = useState(false);
  const tapTimestampsRef = useRef<number[]>([]);
  const adminTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (adminTimeoutRef.current !== null) {
        window.clearTimeout(adminTimeoutRef.current);
      }
    };
  }, []);

  function handleBrandTap() {
    if (adminTransitionActive) {
      return;
    }

    const now = Date.now();
    const recentTaps = tapTimestampsRef.current.filter((timestamp) => now - timestamp <= 3000);
    const nextTaps = [...recentTaps, now];
    tapTimestampsRef.current = nextTaps;

    if (nextTaps.length < 8) {
      return;
    }

    tapTimestampsRef.current = [];
    setAdminTransitionActive(true);
    adminTimeoutRef.current = window.setTimeout(() => {
      onOpenAdmin();
    }, 1500);
  }

  return (
    <section className={`home-screen relative z-10 mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-6xl flex-col justify-center ${adminTransitionActive ? "admin-transition-active" : ""}`}>
      <div className="admin-transition-layer" aria-hidden="true">
        <div className="admin-transition-burst" />
        <div className="admin-transition-ring" />
        <div className="admin-transition-ring admin-transition-ring-secondary" />
      </div>

      <div className="mx-auto mb-10 text-center">
        <h1 className="brand-word text-6xl text-white sm:text-7xl lg:text-8xl">
          <button type="button" className="brand-trigger" onClick={handleBrandTap} disabled={adminTransitionActive} aria-label="Dodo">
            Dodo
          </button>
        </h1>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {Array.from({ length: taskCount }, (_, index) => (
          <TaskCard
            key={index + 1}
            taskNumber={index + 1}
            onOpenTask={onOpenTask}
            onOpenDrop={onOpenDrop}
            disabled={adminTransitionActive}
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
  disabled?: boolean;
};

function TaskCard({ taskNumber, onOpenTask, onOpenDrop, disabled = false }: TaskCardProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (disabled) {
      setHolding(false);
      setProgress(0);
      return;
    }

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
  }, [disabled, holding, onOpenDrop, taskNumber]);

  function cancelHold() {
    setHolding(false);
  }

  return (
    <button
      type="button"
      className="task-tile group relative min-h-64 overflow-hidden rounded-[2rem] p-6 text-left shadow-[0_30px_80px_rgba(15,12,41,0.35)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_30px_100px_rgba(15,12,41,0.45)]"
      onClick={() => {
        if (disabled) {
          return;
        }

        if (progress >= 1) {
          setProgress(0);
          return;
        }

        onOpenTask(taskNumber);
      }}
      onPointerDown={() => {
        if (disabled) {
          return;
        }

        setHolding(true);
      }}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      disabled={disabled}
    >
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 bg-white/20 transition-all duration-75"
        style={{ height: `${progress * 100}%` }}
      />
      <div className="relative z-10 flex h-full flex-col items-center justify-center text-center">
        <p className="mb-4 text-sm font-semibold tracking-[0.25em] text-white/75 uppercase">Tehtävä</p>
        <p className="text-6xl font-black tracking-tight text-white sm:text-7xl">{taskNumber}</p>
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
        title={`Tehtävä #${taskNumber} ei loytynyt`}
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
          <h2 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">Tehtävä #{taskNumber}</h2>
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
          <p className="text-sm font-semibold tracking-[0.4em] text-white/70 uppercase">Tehtävä #{taskNumber} valmis</p>
          <h2 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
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
        description="Tehtävän rakenne muuttui kesken pelin."
        actionLabel="Takaisin etusivulle"
        onAction={onHome}
      />
    );
  }

  return (
    <section className="relative z-10 mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-5xl flex-col justify-center">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-[0.35em] text-white/65 uppercase">Tehtävä #{taskNumber}</p>
          <p className="mt-2 text-base font-semibold text-white/80">{progressLabel}</p>
        </div>
        <div className="timer-pill">{formatDuration(timerValue)}</div>
      </div>

      <div className="feature-panel p-7 sm:p-10">
        <h2 className="max-w-3xl text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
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
        title={`Tehtävä #${taskNumber} ei loytynyt`}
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
          Kuka tippuu tehtävässä #{taskNumber}?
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
          <div className="reveal-result mt-12 space-y-4">
            <p className="reveal-kicker text-base font-semibold tracking-[0.35em] text-amber-200 uppercase">Tehtävän dodo?</p>
            <p className="reveal-name text-5xl font-extrabold tracking-tight text-white sm:text-7xl">{result.playerName}</p>
          </div>
        )}

        {revealed && !result && (
          <div className="reveal-result mt-12 space-y-4">
            <p className="reveal-name text-4xl font-extrabold tracking-tight text-white sm:text-5xl">Ei viela vastauksia</p>
            <p className="reveal-copy mx-auto max-w-xl text-lg leading-8 text-white/80">Anna ensin jonkun suorittaa tehtava, niin paljastus toimii.</p>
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

type AdminTab = "tasks" | "answers";

function AdminScreen({ config, submissions, onBack, onClearAnswers, onResetEverything, onConfigChange }: AdminScreenProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("tasks");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [pendingQuestionScrollTarget, setPendingQuestionScrollTarget] = useState<{ taskId: string; questionId: string } | null>(null);
  const selectedTask = selectedTaskId ? config.tasks.find((task) => task.id === selectedTaskId) ?? null : null;

  useEffect(() => {
    if (pendingQuestionScrollTarget && pendingQuestionScrollTarget.taskId !== selectedTaskId) {
      setPendingQuestionScrollTarget(null);
    }
  }, [pendingQuestionScrollTarget, selectedTaskId]);

  function addTask() {
    const nextTask = createTask(config.tasks.length + 1);
    onConfigChange((currentConfig) => ({
      tasks: [...currentConfig.tasks, nextTask],
    }));
    setActiveTab("tasks");
    setSelectedTaskId(nextTask.id);
  }

  function removeTask(taskId: string) {
    const confirmed = window.confirm("Poistetaanko tämä tehtävä?");

    if (!confirmed) {
      return;
    }

    onConfigChange((currentConfig) => {
      if (currentConfig.tasks.length <= 1) {
        return currentConfig;
      }

      return {
        tasks: currentConfig.tasks.filter((task) => task.id !== taskId),
      };
    });

    if (selectedTaskId === taskId) {
      setSelectedTaskId(null);
    }
  }

  function addQuestion(taskId: string) {
    const sourceTask = config.tasks.find((task) => task.id === taskId);

    if (!sourceTask) {
      return;
    }

    const nextQuestion = createQuestion(sourceTask.questions.length + 1);

    onConfigChange((currentConfig) =>
      updateTask(currentConfig, taskId, (task) => ({
        ...task,
        questions: [...task.questions, nextQuestion],
      })),
    );
    setPendingQuestionScrollTarget({ taskId, questionId: nextQuestion.id });
  }

  function moveTask(taskId: string, direction: "up" | "down") {
    onConfigChange((currentConfig) => {
      const currentIndex = currentConfig.tasks.findIndex((task) => task.id === taskId);

      if (currentIndex < 0) {
        return currentConfig;
      }

      const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;

      return {
        tasks: moveItem(currentConfig.tasks, currentIndex, targetIndex),
      };
    });
  }

  function removeQuestion(taskId: string, questionId: string) {
    const confirmed = window.confirm("Poistetaanko tämä kysymys?");

    if (!confirmed) {
      return;
    }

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

  function moveQuestion(taskId: string, questionId: string, direction: "up" | "down") {
    onConfigChange((currentConfig) =>
      updateTask(currentConfig, taskId, (task) => {
        const currentIndex = task.questions.findIndex((question) => question.id === questionId);

        if (currentIndex < 0) {
          return task;
        }

        const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;

        return {
          ...task,
          questions: moveItem(task.questions, currentIndex, targetIndex),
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

  function moveOption(taskId: string, questionId: string, fromOptionId: string, toOptionId: string) {
    onConfigChange((currentConfig) =>
      updateTask(currentConfig, taskId, (task) => ({
        ...task,
        questions: task.questions.map((question) => {
          if (question.id !== questionId) {
            return question;
          }

          const fromIndex = question.options.findIndex((option) => option.id === fromOptionId);
          const toIndex = question.options.findIndex((option) => option.id === toOptionId);

          return {
            ...question,
            options: moveItem(question.options, fromIndex, toIndex) as AnswerOptionsTuple,
          };
        }),
      })),
    );
  }

  const content = activeTab === "tasks"
    ? (
        selectedTask ? (
          <TaskEditorView
            key={selectedTask.id}
            task={selectedTask}
            taskIndex={config.tasks.findIndex((task) => task.id === selectedTask.id)}
            totalTaskCount={config.tasks.length}
            onBack={() => setSelectedTaskId(null)}
            onAddQuestion={addQuestion}
            onMoveTask={moveTask}
            onRemoveTask={removeTask}
            onMoveQuestion={moveQuestion}
            onRemoveQuestion={removeQuestion}
            onUpdateQuestionPrompt={updateQuestionPrompt}
            onUpdateOptionLabel={updateOptionLabel}
            onUpdateCorrectAnswer={updateCorrectAnswer}
            onMoveOption={moveOption}
            pendingQuestionScrollId={pendingQuestionScrollTarget?.taskId === selectedTask.id ? pendingQuestionScrollTarget.questionId : null}
            onPendingQuestionScrollHandled={() => setPendingQuestionScrollTarget(null)}
          />
        ) : (
          <div>
            <div className="grid gap-3 xl:grid-cols-2">
              {config.tasks.map((task, taskIndex) => (
                <button
                  key={task.id}
                  type="button"
                  className="feature-panel w-full p-3.5 text-left transition duration-200 hover:-translate-y-1 hover:border-white/25"
                  onClick={() => setSelectedTaskId(task.id)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[1.4rem] font-semibold tracking-[0.18em] text-white/60 uppercase">Tehtävä #{taskIndex + 1}</p>
                    </div>
                    <span className="rounded-[999px] border border-white/15 bg-white/8 px-3 py-1.5 text-[0.65rem] font-semibold tracking-[0.16em] text-white/70 uppercase">
                      Muokkaa
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    {task.questions.map((question) => (
                      <div key={question.id} className="rounded-[1rem] border border-white/10 bg-slate-950/30 px-3 py-2">
                        <p className="text-[0.8rem] leading-[1.125rem] text-white/85">{question.prompt}</p>
	                        <p className="mt-1 text-[0.62rem] leading-[0.95rem] text-white/60">
	                          {question.options.map((option, optionIndex) => (
	                            <span
	                              key={option.id}
	                              className={option.id === question.correctOptionId ? "text-emerald-200/85" : undefined}
	                            >
	                              {optionIndex > 0 && <span className="px-1.5 text-amber-200/80">|</span>}
	                              {option.label}
	                            </span>
	                          ))}
                        </p>
                      </div>
                    ))}
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-6 flex justify-center">
              <button type="button" className="glow-button rounded-[999px] px-6 py-3 text-base font-black text-slate-950" onClick={addTask}>
                Lisää tehtävä
              </button>
            </div>
          </div>
        )
      )
    : (
        selectedTask ? (
          <TaskAnswersView
            key={selectedTask.id}
            task={selectedTask}
            taskIndex={config.tasks.findIndex((task) => task.id === selectedTask.id)}
            submissions={getTaskSubmissions(submissions, selectedTask.id)}
            onBack={() => setSelectedTaskId(null)}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {config.tasks.map((task, taskIndex) => {
              const taskSubmissionCount = getTaskSubmissions(submissions, task.id).length;

              return (
                <button
                  key={task.id}
                  type="button"
                  className="feature-panel min-h-44 w-full p-6 text-left transition duration-200 hover:-translate-y-1 hover:border-white/25"
                  onClick={() => setSelectedTaskId(task.id)}
                >
                  <p className="text-3xl font-extrabold tracking-[0.12em] text-white uppercase sm:text-4xl">
                    Tehtävä #{taskIndex + 1}
                  </p>
                  <div className="mt-5 flex items-end gap-3">
                    <p className="text-4xl font-bold tracking-tight text-white">{taskSubmissionCount}</p>
                    <p className="pb-1 text-base font-semibold text-white/75">vastausta</p>
                  </div>
                  <p className="mt-5 text-sm leading-6 text-white/65">{task.questions.length} kysymystä</p>
                </button>
              );
            })}
          </div>
        )
      );

  return (
    <section className="relative z-10 mx-auto w-full max-w-7xl pt-4 pb-32">
      <div className="mb-5 flex items-start justify-between gap-4">
        <button
          type="button"
          className="rounded-[999px] border border-white/20 bg-white/10 px-6 py-3 text-base font-semibold text-white transition hover:bg-white/15"
          onClick={onBack}
        >
          Takaisin
        </button>
        <p className="pt-1 text-right text-sm font-semibold tracking-[0.45em] text-white/65 uppercase">Admin</p>
      </div>

      <div className="mb-8">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">Hallitse tehtäviä ja vastauksia</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-white/75 sm:text-lg">
            Muokkaukset ohittavat oletusasetukset heti.
          </p>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-3">
        <button
          type="button"
          className={`rounded-[999px] px-5 py-3 text-sm font-semibold tracking-[0.22em] uppercase transition ${
            activeTab === "tasks"
              ? "bg-white text-slate-950"
              : "border border-white/15 bg-white/8 text-white hover:bg-white/12"
          }`}
          onClick={() => {
            setActiveTab("tasks");
            setSelectedTaskId(null);
          }}
        >
          Tehtävät
        </button>
        <button
          type="button"
          className={`rounded-[999px] px-5 py-3 text-sm font-semibold tracking-[0.22em] uppercase transition ${
            activeTab === "answers"
              ? "bg-white text-slate-950"
              : "border border-white/15 bg-white/8 text-white hover:bg-white/12"
          }`}
          onClick={() => {
            setActiveTab("answers");
            setSelectedTaskId(null);
          }}
        >
          Vastaukset
        </button>
      </div>

      {content}

      <div className="mt-14 mb-12 flex justify-center">
        <div className="flex flex-wrap justify-center gap-3">
          {activeTab === "answers" && !selectedTask && (
            <button
              type="button"
              className="rounded-[999px] border border-rose-300/40 bg-rose-500/15 px-6 py-3 text-base font-semibold text-rose-50 transition hover:bg-rose-500/25"
              onClick={onClearAnswers}
            >
              Tyhjennä vastaukset
            </button>
          )}
          {activeTab === "tasks" && !selectedTask && (
            <button
              type="button"
              className="rounded-[999px] border border-rose-300/40 bg-rose-500/15 px-6 py-3 text-base font-semibold text-rose-50 transition hover:bg-rose-500/25"
              onClick={onResetEverything}
            >
              Resetoi kaikki
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

type TaskEditorViewProps = {
  task: TaskDefinition;
  taskIndex: number;
  totalTaskCount: number;
  onBack: () => void;
  onAddQuestion: (taskId: string) => void;
  onMoveTask: (taskId: string, direction: "up" | "down") => void;
  onRemoveTask: (taskId: string) => void;
  onMoveQuestion: (taskId: string, questionId: string, direction: "up" | "down") => void;
  onRemoveQuestion: (taskId: string, questionId: string) => void;
  onUpdateQuestionPrompt: (taskId: string, questionId: string, prompt: string) => void;
  onUpdateOptionLabel: (taskId: string, questionId: string, optionId: string, label: string) => void;
  onUpdateCorrectAnswer: (taskId: string, questionId: string, optionId: string) => void;
  onMoveOption: (taskId: string, questionId: string, fromOptionId: string, toOptionId: string) => void;
  pendingQuestionScrollId: string | null;
  onPendingQuestionScrollHandled: () => void;
};

function TaskEditorView({
  task,
  taskIndex,
  totalTaskCount,
  onBack,
  onAddQuestion,
  onMoveTask,
  onRemoveTask,
  onMoveQuestion,
  onRemoveQuestion,
  onUpdateQuestionPrompt,
  onUpdateOptionLabel,
  onUpdateCorrectAnswer,
  onMoveOption,
  pendingQuestionScrollId,
  onPendingQuestionScrollHandled,
}: TaskEditorViewProps) {
  const questionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [draggedOption, setDraggedOption] = useState<{ questionId: string; optionId: string } | null>(null);
  const [dragTargetOption, setDragTargetOption] = useState<{ questionId: string; optionId: string } | null>(null);

  useEffect(() => {
    if (!pendingQuestionScrollId) {
      return;
    }

    const targetQuestion = questionRefs.current[pendingQuestionScrollId];

    if (!targetQuestion) {
      return;
    }

    targetQuestion.scrollIntoView({ behavior: "smooth", block: "start" });
    onPendingQuestionScrollHandled();
  }, [onPendingQuestionScrollHandled, pendingQuestionScrollId, task.questions.length]);

  function handleOptionDragStart(event: DragEvent<HTMLSpanElement>, questionId: string, optionId: string) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", `${questionId}:${optionId}`);
    setDraggedOption({ questionId, optionId });
  }

  function handleOptionDragEnd() {
    setDraggedOption(null);
    setDragTargetOption(null);
  }

  function handleOptionDragOver(event: DragEvent<HTMLLabelElement>, questionId: string, optionId: string) {
    if (!draggedOption || draggedOption.questionId !== questionId || draggedOption.optionId === optionId) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDragTargetOption({ questionId, optionId });
  }

  function handleOptionDragLeave(questionId: string, optionId: string) {
    if (dragTargetOption?.questionId === questionId && dragTargetOption.optionId === optionId) {
      setDragTargetOption(null);
    }
  }

  function handleOptionDrop(event: DragEvent<HTMLLabelElement>, taskId: string, questionId: string, optionId: string) {
    if (!draggedOption || draggedOption.questionId !== questionId || draggedOption.optionId === optionId) {
      return;
    }

    event.preventDefault();
    onMoveOption(taskId, questionId, draggedOption.optionId, optionId);
    setDraggedOption(null);
    setDragTargetOption(null);
  }

  return (
    <article className="feature-panel p-5 sm:p-6">
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <button
            type="button"
            className="rounded-[999px] border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold tracking-[0.18em] text-white/70 uppercase transition hover:bg-white/12"
            onClick={onBack}
          >
            Takaisin tehtäviin
          </button>
          <p className="mt-3 text-xs font-semibold tracking-[0.32em] text-white/60 uppercase">Tehtävä #{taskIndex + 1}</p>
          <p className="mt-1 text-sm text-white/75">{task.questions.length} kysymystä</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-[999px] border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
            onClick={() => onMoveTask(task.id, "up")}
            disabled={taskIndex === 0}
            aria-label="Siirrä tehtävä ylös"
          >
            ↑
          </button>
          <button
            type="button"
            className="rounded-[999px] border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
            onClick={() => onMoveTask(task.id, "down")}
            disabled={taskIndex >= totalTaskCount - 1}
            aria-label="Siirrä tehtävä alas"
          >
            ↓
          </button>
          <button type="button" className="rounded-[999px] border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/15" onClick={() => onAddQuestion(task.id)}>
            Lisää kysymys
          </button>
          <button
            type="button"
            className="rounded-[999px] border border-rose-300/40 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-50 transition hover:bg-rose-500/25"
            onClick={() => onRemoveTask(task.id)}
            disabled={totalTaskCount <= 1}
          >
            Poista tehtävä
          </button>
        </div>
      </div>

      <div className="grid gap-4">
        {task.questions.map((question, questionIndex) => (
          <div
            key={question.id}
            ref={(element) => {
              questionRefs.current[question.id] = element;
            }}
            className="scroll-mt-6 rounded-[1.5rem] border border-white/12 bg-slate-950/30 p-4 sm:p-[1.125rem]"
          >
            <div className="mb-3 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <p className="text-[0.7rem] font-semibold tracking-[0.24em] text-white/60 uppercase">Kysymys {questionIndex + 1}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-[999px] border border-white/15 bg-white/8 px-3 py-1.5 text-[0.7rem] font-semibold text-white transition hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={() => onMoveQuestion(task.id, question.id, "up")}
                  disabled={questionIndex === 0}
                  aria-label="Siirrä kysymys ylös"
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="rounded-[999px] border border-white/15 bg-white/8 px-3 py-1.5 text-[0.7rem] font-semibold text-white transition hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={() => onMoveQuestion(task.id, question.id, "down")}
                  disabled={questionIndex >= task.questions.length - 1}
                  aria-label="Siirrä kysymys alas"
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="rounded-[999px] border border-white/15 bg-white/8 px-3 py-1.5 text-[0.7rem] font-semibold text-white transition hover:bg-white/12"
                  onClick={() => onRemoveQuestion(task.id, question.id)}
                  disabled={task.questions.length <= 1}
                >
                  Poista kysymys
                </button>
              </div>
            </div>

            <label className="block">
              <span className="mb-1.5 block text-[0.68rem] font-semibold tracking-[0.18em] text-white/60 uppercase">Kysymys</span>
              <textarea
                value={question.prompt}
                onChange={(event) => onUpdateQuestionPrompt(task.id, question.id, event.target.value)}
                rows={2}
                className="w-full rounded-[1.1rem] border border-white/15 bg-white/95 px-3 py-2.5 text-sm font-semibold text-slate-950 outline-none transition focus:border-rose-400 focus:ring-4 focus:ring-rose-300/40"
              />
            </label>

            <div className="mt-3 grid gap-2">
              {question.options.map((option, optionIndex) => {
                const isDropTarget = dragTargetOption?.questionId === question.id && dragTargetOption.optionId === option.id;
                const isDraggedOption = draggedOption?.questionId === question.id && draggedOption.optionId === option.id;

                return (
                <label
                  key={option.id}
                  className={`flex items-center gap-2 rounded-[1rem] px-2.5 py-2 transition ${
                    isDropTarget
                      ? "border border-amber-200/60 bg-amber-300/12 ring-2 ring-amber-200/35"
                      : "border border-white/12 bg-white/6"
                  }`}
                  onDragOver={(event) => handleOptionDragOver(event, question.id, option.id)}
                  onDragLeave={() => handleOptionDragLeave(question.id, option.id)}
                  onDrop={(event) => handleOptionDrop(event, task.id, question.id, option.id)}
                >
                  <span
                    draggable
                    onDragStart={(event) => handleOptionDragStart(event, question.id, option.id)}
                    onDragEnd={handleOptionDragEnd}
                    className={`flex h-8 w-8 shrink-0 cursor-grab items-center justify-center rounded-xl text-sm font-black text-white active:cursor-grabbing ${
                      isDraggedOption ? "bg-rose-400/35" : "bg-white/12"
                    }`}
                    title="Raahaa järjestääksesi vastaukset uudelleen"
                  >
                    {OPTION_LETTERS[optionIndex]}
                  </span>
                  <input
                    value={option.label}
                    onChange={(event) => onUpdateOptionLabel(task.id, question.id, option.id, event.target.value)}
                    className="min-w-0 flex-1 rounded-[0.9rem] border border-white/15 bg-white/95 px-2.5 py-2 text-[0.72rem] font-semibold text-slate-950 outline-none transition focus:border-rose-400 focus:ring-4 focus:ring-rose-300/40"
                  />
                  {isDropTarget && (
                    <span className="shrink-0 rounded-[999px] border border-amber-200/45 bg-amber-200/15 px-2 py-1 text-[0.58rem] font-semibold tracking-[0.14em] text-amber-100 uppercase">
                      Pudota tähän
                    </span>
                  )}
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-[999px] border border-white/15 bg-white/8 px-2.5 py-1.5 text-[0.62rem] font-semibold whitespace-nowrap text-white">
                    <input
                      type="radio"
                      name={`correct-${question.id}`}
                      checked={question.correctOptionId === option.id}
                      onChange={() => onUpdateCorrectAnswer(task.id, question.id, option.id)}
                      className="h-3.5 w-3.5 accent-rose-500"
                    />
                    Oikea
                  </span>
                </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </article>
  );
}

type TaskAnswersViewProps = {
  task: TaskDefinition;
  taskIndex: number;
  submissions: Submission[];
  onBack: () => void;
};

function TaskAnswersView({ task, taskIndex, submissions, onBack }: TaskAnswersViewProps) {
  const losingSubmissionId = getLosingSubmission(task, submissions)?.id ?? null;

  return (
    <article className="feature-panel p-4 sm:p-8">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <button
            type="button"
            className="rounded-[999px] border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold tracking-[0.18em] text-white/70 uppercase transition hover:bg-white/12"
            onClick={onBack}
          >
            Takaisin vastauksiin
          </button>
          <p className="mt-4 text-3xl font-extrabold tracking-[0.12em] text-white uppercase sm:text-4xl">
            Tehtävä #{taskIndex + 1}
          </p>
          <p className="mt-2 text-base font-semibold text-white/75">{submissions.length} vastausta</p>
        </div>
      </div>

      {submissions.length > 0 ? (
        <div className="overflow-x-auto rounded-[1.8rem] border border-white/12 bg-slate-950/28 p-1 sm:p-2">
          <table className="min-w-full border-separate border-spacing-0 text-left align-top">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-28 rounded-l-[1.2rem] border-b border-white/12 bg-slate-950/95 px-2.5 py-2.5 text-[0.65rem] font-semibold tracking-[0.16em] text-white/55 uppercase backdrop-blur sm:min-w-32 sm:px-3 sm:py-3">
                  Pelaaja
                </th>
                <th className="min-w-20 border-b border-white/12 bg-slate-950/65 px-2.5 py-2.5 text-[0.65rem] font-semibold tracking-[0.16em] text-white/55 uppercase sm:min-w-24 sm:px-3 sm:py-3">
                  Aika
                </th>
                {task.questions.map((question, questionIndex) => (
                  <th
                    key={question.id}
                    className="min-w-44 border-b border-white/12 bg-slate-950/65 px-2.5 py-2.5 text-xs font-semibold tracking-[0.1em] text-white/65 sm:min-w-48 sm:px-3 sm:py-3"
                  >
                    <span className="block uppercase text-white/45">Kysymys {questionIndex + 1}</span>
                    <span className="mt-1.5 block text-sm leading-5 text-white/80">{question.prompt}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {submissions.map((submission) => (
                <tr key={submission.id}>
                  <td className="sticky left-0 z-10 border-b border-white/8 bg-slate-950/92 px-2.5 py-2.5 align-top backdrop-blur sm:px-3 sm:py-3">
                    <p
                      className={`text-sm font-bold leading-5 ${
                        submission.id === losingSubmissionId ? "text-rose-300" : "text-white"
                      }`}
                    >
                      {submission.playerName}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[0.7rem] text-white/55">
                      <p>{formatSubmissionTime(submission.completedAt)}</p>
                      <p className="font-semibold text-white/65">
                        {countCorrectAnswers(task, submission)}/{task.questions.length}
                      </p>
                    </div>
                  </td>
                  <td className="border-b border-white/8 px-2.5 py-2.5 text-xs font-semibold whitespace-nowrap text-white/75 sm:px-3 sm:py-3">
                    {formatDuration(submission.totalDurationMs)}
                  </td>
                  {task.questions.map((question) => {
                    const answer = submission.answers.find((item) => item.questionId === question.id) ?? null;
                    const isCorrect = answer ? getSubmissionAnswerCorrect(task, answer) : false;

                    return (
                      <td key={question.id} className="border-b border-white/8 px-2.5 py-2.5 sm:px-3 sm:py-3">
                        {answer ? (
                          <p
                            className={`text-sm font-semibold leading-5 ${
                              isCorrect ? "text-emerald-200" : "text-rose-200"
                            }`}
                          >
                            {answer.selectedLabel}
                          </p>
                        ) : (
                          <p className="text-sm text-white/55">Ei vastausta</p>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-[1.8rem] border border-white/12 bg-slate-950/28 p-8 text-center">
          <p className="text-3xl font-bold tracking-tight text-white">Ei vielä vastauksia</p>
          <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-white/70">
            Kun pelaajat suorittavat tämän tehtävän, kaikki vastaukset näkyvät täällä taulukossa.
          </p>
        </div>
      )}
    </article>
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
        <h2 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">{title}</h2>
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

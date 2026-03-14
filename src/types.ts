export type AnswerOption = {
  id: string;
  label: string;
};

export type AnswerOptionsTuple = [AnswerOption, AnswerOption, AnswerOption, AnswerOption];

export type QuestionDefinition = {
  id: string;
  prompt: string;
  options: AnswerOptionsTuple;
  correctOptionId: string;
};

export type TaskDefinition = {
  id: string;
  questions: QuestionDefinition[];
};

export type MyyraConfig = {
  tasks: TaskDefinition[];
};

export type SubmissionAnswer = {
  questionId: string;
  questionPrompt: string;
  selectedOptionId: string;
  selectedLabel: string;
  correct: boolean;
};

export type Submission = {
  id: string;
  taskId: string;
  playerName: string;
  completedAt: string;
  totalDurationMs: number;
  answers: SubmissionAnswer[];
};

import type { MyyraConfig } from "./types";

export const defaultTaskConfig: MyyraConfig = {
  tasks: [
    {
      id: "task-1",
      questions: [
        {
          id: "task-1-question-1",
          prompt: "Minkä värinen banaani on yleensä kypsänä?",
          options: [
            { id: "task-1-question-1-option-a", label: "Sininen" },
            { id: "task-1-question-1-option-b", label: "Keltainen" },
            { id: "task-1-question-1-option-c", label: "Musta" },
            { id: "task-1-question-1-option-d", label: "Violetti" },
          ],
          correctOptionId: "task-1-question-1-option-b",
        },
        {
          id: "task-1-question-2",
          prompt: "Kuinka monta päivää on viikossa?",
          options: [
            { id: "task-1-question-2-option-a", label: "5" },
            { id: "task-1-question-2-option-b", label: "6" },
            { id: "task-1-question-2-option-c", label: "7" },
            { id: "task-1-question-2-option-d", label: "8" },
          ],
          correctOptionId: "task-1-question-2-option-c",
        },
        {
          id: "task-1-question-3",
          prompt: "Mikä eläin sanoo yleensä 'miau'?",
          options: [
            { id: "task-1-question-3-option-a", label: "Kissa" },
            { id: "task-1-question-3-option-b", label: "Lammas" },
            { id: "task-1-question-3-option-c", label: "Hevonen" },
            { id: "task-1-question-3-option-d", label: "Kala" },
          ],
          correctOptionId: "task-1-question-3-option-a",
        },
      ],
    },
    {
      id: "task-2",
      questions: [
        {
          id: "task-2-question-1",
          prompt: "Mikä vuodenaika tulee kesän jälkeen?",
          options: [
            { id: "task-2-question-1-option-a", label: "Talvi" },
            { id: "task-2-question-1-option-b", label: "Kevät" },
            { id: "task-2-question-1-option-c", label: "Syksy" },
            { id: "task-2-question-1-option-d", label: "Juhannus" },
          ],
          correctOptionId: "task-2-question-1-option-c",
        },
        {
          id: "task-2-question-2",
          prompt: "Kuinka monta jalkaa hämähäkillä on?",
          options: [
            { id: "task-2-question-2-option-a", label: "6" },
            { id: "task-2-question-2-option-b", label: "8" },
            { id: "task-2-question-2-option-c", label: "10" },
            { id: "task-2-question-2-option-d", label: "12" },
          ],
          correctOptionId: "task-2-question-2-option-b",
        },
        {
          id: "task-2-question-3",
          prompt: "Millä planeetalla me asumme?",
          options: [
            { id: "task-2-question-3-option-a", label: "Marsilla" },
            { id: "task-2-question-3-option-b", label: "Venuksella" },
            { id: "task-2-question-3-option-c", label: "Kuulla" },
            { id: "task-2-question-3-option-d", label: "Maassa" },
          ],
          correctOptionId: "task-2-question-3-option-d",
        },
      ],
    },
    {
      id: "task-3",
      questions: [
        {
          id: "task-3-question-1",
          prompt: "Mikä kirjain tulee A:n jälkeen?",
          options: [
            { id: "task-3-question-1-option-a", label: "C" },
            { id: "task-3-question-1-option-b", label: "D" },
            { id: "task-3-question-1-option-c", label: "B" },
            { id: "task-3-question-1-option-d", label: "E" },
          ],
          correctOptionId: "task-3-question-1-option-c",
        },
        {
          id: "task-3-question-2",
          prompt: "Kuinka monta tuntia vuorokaudessa on?",
          options: [
            { id: "task-3-question-2-option-a", label: "12" },
            { id: "task-3-question-2-option-b", label: "18" },
            { id: "task-3-question-2-option-c", label: "20" },
            { id: "task-3-question-2-option-d", label: "24" },
          ],
          correctOptionId: "task-3-question-2-option-d",
        },
        {
          id: "task-3-question-3",
          prompt: "Mikä juoma tehdään yleensä vedestä ja teelehdistä?",
          options: [
            { id: "task-3-question-3-option-a", label: "Tee" },
            { id: "task-3-question-3-option-b", label: "Mehu" },
            { id: "task-3-question-3-option-c", label: "Kaakao" },
            { id: "task-3-question-3-option-d", label: "Limonadi" },
          ],
          correctOptionId: "task-3-question-3-option-a",
        },
      ],
    },
  ],
};

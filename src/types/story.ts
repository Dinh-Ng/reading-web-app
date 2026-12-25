export type Story = {
  id: string;
  title: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  author?: string;
  authorLink?: string;
  source?: string;
  chapterCount?: number;
};

export type Chapter = {
  id: string;
  title: string;
  content: string;
  index?: number;
};

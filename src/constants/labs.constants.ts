import type { ChapterMeta, LabMeta } from '../types/lab.types';

export const CHAPTERS: ChapterMeta[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'oscillation', label: 'Dao động' },
  { id: 'waves', label: 'Sóng' },
  { id: 'electric-field', label: 'Điện trường' },
  { id: 'circuits', label: 'Dòng điện. Mạch điện' },
];

export const LABS: LabMeta[] = [
  {
    id: 'oscillation',
    title: 'Dao động điều hoà',
    tabLabel: 'Dao động',
    chapter: 'oscillation',
    chapterLabel: 'Dao động',
    implemented: true,
  },
  {
    id: 'mechanical-waves',
    title: 'Sóng cơ & Sóng dừng',
    tabLabel: 'Sóng cơ',
    chapter: 'waves',
    chapterLabel: 'Sóng',
    implemented: true,
  },
  {
    id: 'acoustics',
    title: 'Âm học & Dao động kí',
    tabLabel: 'Âm học',
    chapter: 'waves',
    chapterLabel: 'Sóng',
    implemented: true,
  },
  {
    id: 'interference',
    title: 'Giao thoa sóng & Khe Young',
    tabLabel: 'Giao thoa',
    chapter: 'waves',
    chapterLabel: 'Sóng',
    implemented: true,
  },
  {
    id: 'electric-field',
    title: 'Điện trường & Quỹ đạo',
    tabLabel: 'Điện trường',
    chapter: 'electric-field',
    chapterLabel: 'Điện trường',
    implemented: true,
  },
  {
    id: 'circuits',
    title: 'Mạch điện & Đo Pin',
    tabLabel: 'Mạch điện',
    chapter: 'circuits',
    chapterLabel: 'Dòng điện. Mạch điện',
    implemented: true,
  },
];

// Built-in demo dataset. Used only when the real API is unreachable or
// the visitor is not authenticated, so local previews and screenshots
// always show a complete product. Real API data always wins.

export const DEMO_USER = { name: 'Admin', email: 'admin@college.edu', role: 'IQAC cell' };

export const demoForms = [
  {
    id: 1, slug: 'course-feedback', title: 'Course Feedback', category: 'Academics',
    description: 'End-of-semester feedback on teaching, pace and course material.',
    anonymous: true, status: 'live', responses: 486, avgRating: 4.2, closesAt: '2026-12-24',
    questions: [
      { id: 1, label: 'How clearly does the faculty explain concepts?', type: 'rating' },
      { id: 2, label: 'How is the pace of the class?', type: 'rating' },
      { id: 3, label: 'What should we improve?', type: 'text' },
    ],
  },
  {
    id: 2, slug: 'lab-feedback', title: 'Computer Lab Feedback', category: 'Laboratory',
    description: 'Lab systems, software and staff support during practicals.',
    anonymous: true, status: 'live', responses: 312, avgRating: 3.6, closesAt: '2026-12-24',
    questions: [
      { id: 1, label: 'How is the lab system performance?', type: 'rating' },
      { id: 2, label: 'How helpful is the lab staff?', type: 'rating' },
      { id: 3, label: 'What should we improve?', type: 'text' },
    ],
  },
  {
    id: 3, slug: 'canteen-feedback', title: 'Canteen & Hygiene', category: 'Canteen',
    description: 'Food quality, hygiene, pricing and waiting time.',
    anonymous: true, status: 'live', responses: 204, avgRating: 3.4, closesAt: '2026-12-31',
    questions: [
      { id: 1, label: 'How is the food quality?', type: 'rating' },
      { id: 2, label: 'How clean is the canteen?', type: 'rating' },
      { id: 3, label: 'Any suggestion for the canteen?', type: 'text' },
    ],
  },
  {
    id: 4, slug: 'hostel-feedback', title: 'Hostel Facilities', category: 'Hostel',
    description: 'Rooms, Wi-Fi, water, food and warden support.',
    anonymous: false, status: 'live', responses: 168, avgRating: 3.8, closesAt: '2026-12-31',
    questions: [
      { id: 1, label: 'How is the hostel Wi-Fi?', type: 'rating' },
      { id: 2, label: 'How are the room facilities?', type: 'rating' },
      { id: 3, label: 'What needs attention first?', type: 'text' },
    ],
  },
  {
    id: 5, slug: 'workshop-feedback', title: 'Workshop Feedback', category: 'Events',
    description: 'Feedback for workshops, guest lectures and training sessions.',
    anonymous: true, status: 'closed', responses: 114, avgRating: 4.6, closesAt: '2026-12-10',
    questions: [
      { id: 1, label: 'How useful was the session?', type: 'rating' },
      { id: 2, label: 'How was the speaker?', type: 'rating' },
      { id: 3, label: 'What topic should we cover next?', type: 'text' },
    ],
  },
];

const R = (id, formTitle, category, name, rating, comment, createdAt, sentiment, score, topic, keywords, priority, spam = false, status = 'new') =>
  ({ id, formTitle, category, name, rating, comment, createdAt, sentiment, score, topic, keywords, priority, spam, status });

export const demoResponses = [
  R(1, 'Computer Lab Feedback', 'Laboratory', 'Anonymous', 2, 'Lab systems are very slow during practicals, it takes 10 minutes just to open the IDE.', '2026-12-17T09:12:00', 'negative', -0.72, 'Lab systems', ['slow systems', 'practicals', 'IDE'], 'high'),
  R(2, 'Course Feedback', 'Academics', 'Anonymous', 5, 'Faculty explains concepts very clearly with real examples. Best subject this semester.', '2026-12-17T08:40:00', 'positive', 0.86, 'Teaching', ['clear explanation', 'examples'], 'low'),
  R(3, 'Canteen & Hygiene', 'Canteen', 'Anonymous', 3, 'Canteen food is okay, but hygiene should improve. Tables are not cleaned between batches.', '2026-12-16T13:05:00', 'neutral', -0.18, 'Canteen', ['food', 'hygiene', 'tables'], 'medium'),
  R(4, 'Workshop Feedback', 'Events', 'Priya S.', 5, 'Best workshop this year, learned a lot about Git and deployment in one day.', '2026-12-16T11:20:00', 'positive', 0.91, 'Workshop', ['Git', 'deployment', 'learned'], 'low'),
  R(5, 'Computer Lab Feedback', 'Laboratory', 'Anonymous', 1, 'asdfgh qwerty repeated text asdfgh qwerty', '2026-12-16T10:02:00', 'negative', -0.05, '—', [], 'review', true),
  R(6, 'Hostel Facilities', 'Hostel', 'Rahul V.', 2, 'Wi-Fi in the hostel drops every night after 9 PM. Cannot attend online classes from the room.', '2026-12-15T21:44:00', 'negative', -0.68, 'Wi-Fi', ['Wi-Fi drops', 'night', 'online classes'], 'high'),
  R(7, 'Course Feedback', 'Academics', 'Anonymous', 3, 'Class pace is too fast in the last two units. Please add revision sessions before exams.', '2026-12-15T16:30:00', 'neutral', -0.24, 'Class pace', ['pace', 'revision', 'exams'], 'medium'),
  R(8, 'Course Feedback', 'Academics', 'Sneha K.', 5, 'Notes and recorded lectures shared after every class are very helpful for revision.', '2026-12-15T15:10:00', 'positive', 0.79, 'Teaching', ['notes', 'recordings', 'revision'], 'low'),
  R(9, 'Canteen & Hygiene', 'Canteen', 'Anonymous', 2, 'Long queue at lunch and the same menu every day. Please add more variety and a second counter.', '2026-12-15T12:48:00', 'negative', -0.55, 'Canteen', ['queue', 'menu', 'variety'], 'medium'),
  R(10, 'Computer Lab Feedback', 'Laboratory', 'Anonymous', 4, 'Lab staff is supportive and helps quickly when a system has an issue.', '2026-12-14T14:22:00', 'positive', 0.64, 'Lab staff', ['supportive staff'], 'low'),
  R(11, 'Hostel Facilities', 'Hostel', 'Anonymous', 4, 'Rooms are clean and the warden responds fast. Hot water timing can be extended in winter.', '2026-12-14T09:15:00', 'positive', 0.58, 'Hostel', ['clean rooms', 'hot water'], 'low'),
  R(12, 'Course Feedback', 'Academics', 'Anonymous', 2, 'Projector in Room 204 is not working since last week, half the class cannot see the slides.', '2026-12-13T11:37:00', 'negative', -0.61, 'Classroom', ['projector', 'Room 204', 'slides'], 'high'),
  R(13, 'Workshop Feedback', 'Events', 'Arjun M.', 4, 'Good hands-on session. Would be better with more practice time and a certificate.', '2026-12-13T10:05:00', 'positive', 0.52, 'Workshop', ['hands-on', 'practice', 'certificate'], 'low'),
  R(14, 'Course Feedback', 'Academics', 'Anonymous', 4, 'Placement training sessions are useful, mock interviews gave me confidence.', '2026-12-12T17:26:00', 'positive', 0.71, 'Placement', ['mock interviews', 'confidence'], 'low'),
  R(15, 'Canteen & Hygiene', 'Canteen', 'Kavya R.', 5, 'New breakfast items are tasty and prices are reasonable for students.', '2026-12-12T09:03:00', 'positive', 0.77, 'Canteen', ['breakfast', 'prices'], 'low'),
  R(16, 'Hostel Facilities', 'Hostel', 'Anonymous', 3, 'Mess food is average. Sunday special is good, weekday dinner needs improvement.', '2026-12-11T20:18:00', 'neutral', -0.08, 'Hostel food', ['mess food', 'dinner'], 'medium'),
  R(17, 'Course Feedback', 'Academics', 'Anonymous', 5, 'Library timing extension till 8 PM is a great decision, very useful during exams.', '2026-12-11T18:41:00', 'positive', 0.88, 'Library', ['library timing', 'exams'], 'low'),
  R(18, 'Computer Lab Feedback', 'Laboratory', 'Anonymous', 3, 'Systems in row 3 hang often, other rows are fine. Please check those machines.', '2026-12-11T12:14:00', 'neutral', -0.31, 'Lab systems', ['row 3', 'hang'], 'medium'),
];

export const demoIssues = [
  { id: 1, title: 'Lab systems slow', topic: 'Lab systems', priority: 'high', status: 'open', owner: 'Lab Admin', count: 47, note: 'Due 20 Dec' },
  { id: 2, title: 'Canteen hygiene', topic: 'Canteen', priority: 'high', status: 'open', owner: 'Canteen In-charge', count: 31, note: 'Tables not cleaned between batches' },
  { id: 3, title: 'Projector not working — Room 204', topic: 'Classroom', priority: 'high', status: 'open', owner: 'Maintenance', count: 9, note: 'Reported since last week' },
  { id: 4, title: 'Canteen lunch queue', topic: 'Canteen', priority: 'medium', status: 'open', owner: 'Canteen In-charge', count: 14, note: 'Second counter requested' },
  { id: 5, title: 'Hostel hot water timing', topic: 'Hostel', priority: 'low', status: 'open', owner: 'Warden', count: 6, note: 'Extend in winter' },
  { id: 6, title: 'Hostel Wi-Fi drops', topic: 'Wi-Fi', priority: 'medium', status: 'in_progress', owner: 'IT Cell', count: 24, note: 'Router replacement started' },
  { id: 7, title: 'Class pace too fast', topic: 'Class pace', priority: 'medium', status: 'in_progress', owner: 'HOD, CSE', count: 18, note: 'Revision sessions planned' },
  { id: 8, title: 'Lab row 3 machines hang', topic: 'Lab systems', priority: 'medium', status: 'in_progress', owner: 'Lab Admin', count: 11, note: 'RAM upgrade quoted' },
  { id: 9, title: 'Mess dinner quality', topic: 'Hostel food', priority: 'medium', status: 'in_progress', owner: 'Warden', count: 13, note: 'Menu review with contractor' },
  { id: 10, title: 'Library timing extended', topic: 'Library', priority: 'low', status: 'resolved', owner: 'Librarian', count: 63, note: 'Now open till 8 PM. Shown on Actions Taken.' },
  { id: 11, title: 'Projector repaired — Room 204', topic: 'Classroom', priority: 'medium', status: 'resolved', owner: 'Maintenance', count: 9, note: 'Lamp replaced, verified in class' },
  { id: 12, title: 'Workshop certificates issued', topic: 'Workshop', priority: 'low', status: 'resolved', owner: 'Training Cell', count: 22, note: 'Sent to all participants' },
  { id: 13, title: 'Extra drinking water point', topic: 'Facilities', priority: 'low', status: 'resolved', owner: 'Maintenance', count: 17, note: 'Installed near Block B' },
];

export const demoDashboard = {
  kpis: { responses: 1284, avgRating: 4.1, positivePct: 62, negativePct: 22, openIssues: 9 },
  sentiment: { positive: 62, neutral: 16, negative: 22 },
  trend: [
    { label: 'Thu', count: 96, avg: 3.9 },
    { label: 'Fri', count: 121, avg: 4.0 },
    { label: 'Sat', count: 58, avg: 4.2 },
    { label: 'Sun', count: 44, avg: 4.1 },
    { label: 'Mon', count: 168, avg: 4.0 },
    { label: 'Tue', count: 184, avg: 4.1 },
    { label: 'Wed', count: 142, avg: 4.2 },
  ],
  topIssues: [
    { topic: 'Lab systems slow', count: 47, sentiment: 'negative', priority: 'high' },
    { topic: 'Canteen hygiene', count: 31, sentiment: 'negative', priority: 'high' },
    { topic: 'Wi-Fi in hostel', count: 24, sentiment: 'negative', priority: 'medium' },
    { topic: 'Class pace too fast', count: 18, sentiment: 'neutral', priority: 'medium' },
  ],
  aiSummary:
    'Teaching is rated well this semester — clear explanations and shared notes are praised repeatedly. Lab performance is the main repeated complaint (47 mentions), followed by canteen hygiene. Students noticed and appreciated the library timing extension.',
  recent: demoResponses.slice(0, 5),
};

// Small local analyser so the public form can show an AI-style result
// even in demo mode. The real backend does this server-side.
const POS = ['good', 'great', 'best', 'excellent', 'helpful', 'clear', 'clearly', 'supportive', 'clean', 'tasty', 'useful', 'fast', 'love', 'happy', 'learned', 'confidence', 'reasonable'];
const NEG = ['slow', 'bad', 'worst', 'poor', 'dirty', 'hygiene', 'drops', 'hang', 'not working', 'queue', 'problem', 'issue', 'broken', 'late', 'rude', 'cold', 'average'];
const TOPICS = [
  [/lab|system|computer|ide/i, 'Lab systems'],
  [/canteen|food|mess|hygiene|breakfast|lunch/i, 'Canteen'],
  [/wi-?fi|internet|network/i, 'Wi-Fi'],
  [/faculty|teacher|teaching|class|pace|lecture/i, 'Teaching'],
  [/hostel|room|warden/i, 'Hostel'],
  [/library|book/i, 'Library'],
  [/workshop|session|speaker/i, 'Workshop'],
  [/placement|interview|training/i, 'Placement'],
  [/projector|classroom/i, 'Classroom'],
  [/bus|transport/i, 'Transport'],
];

export function analyzeLocal(comment = '', rating = 3) {
  const text = comment.toLowerCase();
  const spam = /(.)\1{5,}/.test(text) || /\b(asdf|qwerty|zxcv|lorem)\b/.test(text) || (text.trim().length > 0 && text.trim().split(/\s+/).length < 2 && rating <= 1);
  let score = (rating - 3) / 2.5;
  POS.forEach((w) => { if (text.includes(w)) score += 0.12; });
  NEG.forEach((w) => { if (text.includes(w)) score -= 0.12; });
  score = Math.max(-1, Math.min(1, Math.round(score * 100) / 100));
  const sentiment = spam ? 'negative' : score > 0.15 ? 'positive' : score < -0.15 ? 'negative' : 'neutral';
  const topicHit = TOPICS.find(([re]) => re.test(comment));
  const keywords = [...POS, ...NEG].filter((w) => text.includes(w)).slice(0, 4);
  const priority = spam ? 'review' : sentiment === 'negative' && score < -0.5 ? 'high' : sentiment === 'negative' ? 'medium' : 'low';
  return { sentiment, score, topic: spam ? '—' : topicHit ? topicHit[1] : 'General', keywords, priority, spam };
}

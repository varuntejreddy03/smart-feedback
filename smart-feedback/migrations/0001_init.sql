-- Smart Feedback: initial schema + seed data (D1 / SQLite)
-- Password hashing: PBKDF2-HMAC-SHA256, 100000 iterations, 256-bit key,
-- salt + hash as lowercase hex (see functions/_lib/auth.js).
-- Demo logins: admin@college.edu / admin123 (admin)
--              faculty@college.edu / faculty123 (faculty)

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'faculty'
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS forms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  description TEXT DEFAULT '',
  anonymous INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Open',
  closes_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id INTEGER NOT NULL REFERENCES forms(id),
  label TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'text',
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id INTEGER NOT NULL REFERENCES forms(id),
  name TEXT NOT NULL DEFAULT 'Anonymous',
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS analysis (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  response_id INTEGER NOT NULL REFERENCES responses(id),
  sentiment TEXT NOT NULL,
  score REAL NOT NULL,
  topic TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT '[]',
  priority TEXT NOT NULL DEFAULT 'Low',
  spam INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS issues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Medium',
  status TEXT NOT NULL DEFAULT 'Open',
  owner TEXT NOT NULL DEFAULT 'Unassigned',
  count INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_responses_form ON responses(form_id);
CREATE INDEX IF NOT EXISTS idx_analysis_response ON analysis(response_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- Demo users (PBKDF2 hashes computed with the salts below)
INSERT INTO users (id, name, email, password_hash, salt, role) VALUES
  (1, 'Admin', 'admin@college.edu',
   '44138abc921d1c95bb573a09516cd4c82e8271fc3d9604b7c5f7f1bf26b6292d',
   'a1b2c3d4e5f60718293a4b5c6d7e8f90', 'admin'),
  (2, 'Faculty Member', 'faculty@college.edu',
   '2782176df369205ffc51ca0977fc381a2d7b8844dcd5bda7a01910459a98ac1b',
   '0f1e2d3c4b5a69788796a5b4c3d2e1f0', 'faculty');

INSERT INTO forms (id, slug, title, category, description, anonymous, status, closes_at, created_at) VALUES
  (1, 'course-feedback', 'Course Feedback', 'Academics',
   'Share your experience with teaching, syllabus coverage and faculty support.', 0, 'Open', '2027-01-15', '2026-12-10 09:00:00'),
  (2, 'lab-facilities', 'Lab Facilities', 'Infrastructure',
   'Tell us about lab systems, software, equipment and lab support.', 1, 'Open', '2027-01-15', '2026-12-10 09:05:00'),
  (3, 'canteen-services', 'Canteen Services', 'Campus Life',
   'Rate canteen food quality, hygiene, pricing and service.', 1, 'Open', '2027-01-20', '2026-12-10 09:10:00');

INSERT INTO questions (form_id, label, type, sort) VALUES
  (1, 'How would you rate the teaching quality?', 'rating', 0),
  (1, 'Are concepts explained clearly in class?', 'rating', 1),
  (1, 'What should we improve in this course?', 'text', 2),
  (2, 'How would you rate the lab systems?', 'rating', 0),
  (2, 'Is the required software available and working?', 'rating', 1),
  (2, 'Any lab issue we should fix first?', 'text', 2),
  (3, 'How would you rate the food quality?', 'rating', 0),
  (3, 'How is the hygiene and seating?', 'rating', 1),
  (3, 'What menu or service change do you want?', 'text', 2);

INSERT INTO responses (id, form_id, name, rating, comment, created_at) VALUES
  (1, 1, 'Ananya Sharma', 5, 'Faculty is very helpful and concepts are well explained in every lecture.', '2026-12-11 10:15:00'),
  (2, 1, 'Rohan Verma', 4, 'Good teaching overall, notes are useful but assignments are a bit difficult.', '2026-12-12 09:40:00'),
  (3, 1, 'Anonymous', 2, 'Lectures are boring and syllabus is rushed, doubts are not cleared properly.', '2026-12-13 14:05:00'),
  (4, 1, 'Sneha Reddy', 5, 'Excellent teaching, faculty helpful with doubts even after class. Thank you!', '2026-12-14 11:20:00'),
  (5, 1, 'Arjun Patel', 3, 'Average course, some topics are confusing and explanation is unclear.', '2026-12-15 16:30:00'),
  (6, 1, 'Kavya Nair', 4, 'Interesting classes and practical examples make concepts easy to understand.', '2026-12-17 09:10:00'),
  (7, 2, 'Vikram Singh', 1, 'Lab systems are very slow, computers hang during practicals. Urgent fix needed.', '2026-12-11 13:45:00'),
  (8, 2, 'Anonymous', 2, 'Slow lab and outdated software, half the systems are not working.', '2026-12-12 15:25:00'),
  (9, 2, 'Priya Menon', 4, 'Lab is clean and equipment is well maintained, practicals are useful.', '2026-12-13 10:50:00'),
  (10, 2, 'Rahul Kumar', 2, 'WiFi not working in the lab block, internet disconnects again and again.', '2026-12-15 12:15:00'),
  (11, 2, 'Divya Iyer', 3, 'Systems are okay but projector is faulty and keyboard of many PCs is damaged.', '2026-12-16 14:40:00'),
  (12, 2, 'Anonymous', 1, 'Terrible lab experience, slow computers and no response from lab staff.', '2026-12-17 11:05:00'),
  (13, 3, 'Manish Gupta', 5, 'Canteen food is tasty and fresh, prices are affordable for students.', '2026-12-11 12:30:00'),
  (14, 3, 'Anonymous', 2, 'Food is stale and canteen is crowded, hygiene is very poor.', '2026-12-13 13:15:00'),
  (15, 3, 'Shreya Bose', 4, 'Good lunch options and friendly staff, coffee is nice.', '2026-12-14 12:45:00'),
  (16, 3, 'Kiran Rao', 2, 'Canteen food quality is bad and menu never changes, too expensive now.', '2026-12-16 13:20:00'),
  (17, 3, 'Neha Joshi', 3, 'Average food, sometimes cold but service is quick.', '2026-12-16 17:10:00'),
  (18, 3, 'Anonymous', 1, 'Disgusting smell near canteen, unhygienic tables and rude staff.', '2026-12-17 13:35:00');

INSERT INTO analysis (id, response_id, sentiment, score, topic, keywords, priority, spam) VALUES
  (1, 1, 'positive', 0.95, 'Teaching', '["helpful","faculty","concepts","well","explained"]', 'Low', 0),
  (2, 2, 'positive', 0.72, 'Teaching', '["good","useful","difficult","teaching","overall"]', 'Low', 0),
  (3, 3, 'negative', -0.57, 'Teaching', '["boring","lectures","syllabus","rushed","doubts"]', 'High', 0),
  (4, 4, 'positive', 0.98, 'Teaching', '["excellent","helpful","teaching","faculty","doubts"]', 'Low', 0),
  (5, 5, 'negative', -0.76, 'Teaching', '["average","confusing","unclear","course","topics"]', 'High', 0),
  (6, 6, 'positive', 0.89, 'Teaching', '["interesting","practical","easy","classes","examples"]', 'Low', 0),
  (7, 7, 'negative', -0.78, 'Labs & Systems', '["slow","systems","computers","hang","practicals"]', 'Urgent', 0),
  (8, 8, 'negative', -0.97, 'Labs & Systems', '["slow","outdated","software","half","systems"]', 'Urgent', 0),
  (9, 9, 'positive', 0.89, 'Labs & Systems', '["clean","useful","equipment","well","maintained"]', 'Low', 0),
  (10, 10, 'negative', -0.97, 'WiFi/Network', '["disconnects","again","wifi","working","block"]', 'Urgent', 0),
  (11, 11, 'negative', -0.76, 'Labs & Systems', '["okay","faulty","damaged","systems","projector"]', 'High', 0),
  (12, 12, 'negative', -0.99, 'Labs & Systems', '["terrible","slow","experience","computers","response"]', 'High', 0),
  (13, 13, 'positive', 0.91, 'Canteen', '["tasty","fresh","affordable","canteen","food"]', 'Low', 0),
  (14, 14, 'negative', -0.96, 'Canteen', '["stale","crowded","poor","food","canteen"]', 'High', 0),
  (15, 15, 'positive', 0.93, 'Canteen', '["good","friendly","nice","lunch","options"]', 'Low', 0),
  (16, 16, 'negative', -0.89, 'Canteen', '["never","expensive","canteen","food","quality"]', 'High', 0),
  (17, 17, 'neutral', 0, 'Canteen', '["average","cold","quick","food","sometimes"]', 'Low', 0),
  (18, 18, 'negative', -0.99, 'Canteen', '["disgusting","smell","unhygienic","rude","near"]', 'High', 0);

INSERT INTO issues (id, title, topic, priority, status, owner, count, created_at, updated_at) VALUES
  (1, 'Slow lab systems during practicals', 'Labs & Systems', 'Urgent', 'Open', 'IT Support', 4, '2026-12-12 16:00:00', '2026-12-17 11:05:00'),
  (2, 'WiFi not working in lab block', 'WiFi/Network', 'High', 'In Progress', 'Network Team', 1, '2026-12-15 12:30:00', '2026-12-16 10:00:00'),
  (3, 'Canteen hygiene and food quality complaints', 'Canteen', 'High', 'Open', 'Canteen Manager', 3, '2026-12-13 14:00:00', '2026-12-17 13:35:00'),
  (4, 'Lectures rushed, doubts not cleared', 'Teaching', 'Medium', 'Open', 'HOD Office', 2, '2026-12-13 15:00:00', '2026-12-15 16:30:00'),
  (5, 'Faulty projector and damaged keyboards', 'Labs & Systems', 'Medium', 'Resolved', 'IT Support', 1, '2026-12-16 15:00:00', '2026-12-17 10:00:00');

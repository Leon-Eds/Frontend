// Backend address; set NEXT_PUBLIC_API_BASE_URL to point the app at another backend
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'https://leoned.vercel.app/api';

// ─── Helpers ───────────────────────────────────────────────────────────

export function getAuthHeaders(): HeadersInit {
  if (typeof window === 'undefined') return { 'Content-Type': 'application/json' };
  const token = localStorage.getItem('leoned_token');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  
  // Defensive check: don't send "Bearer undefined" or "Bearer null"
  if (token && token !== 'undefined' && token !== 'null') {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Attach School-Id header from stored user data for school-scoped endpoints
  let sid: string | undefined;
  try {
    const user = JSON.parse(localStorage.getItem('leoned_user') || '{}');
    sid = user.schoolId || user.SchoolId || user.school?.id || user.school?._id || user.student?.schoolId || user.student?.SchoolId;
  } catch {
    // Silently ignore parse errors
  }

  // Fallback: decode the JWT token to extract schoolId from its payload
  if (!sid && token) {
    try {
      let base64 = token.split('.')[1];
      base64 = base64.replace(/-/g, '+').replace(/_/g, '/');
      while (base64.length % 4) { base64 += '='; }
      const payload = JSON.parse(atob(base64));
      sid = payload.schoolId || payload.SchoolId || payload.school_id || payload.sid;
    } catch {
      // Silently ignore decode errors
    }
  }

  // The backend takes the school from the logged-in account; this header only matters for super admins
  if (sid) {
    headers['School-Id'] = sid;
  }

  return headers;
}

function getAuthHeadersMultipart(): HeadersInit {
  if (typeof window === 'undefined') return {};
  const token = localStorage.getItem('leoned_token');
  const headers: Record<string, string> = {};
  if (token && token !== 'undefined' && token !== 'null') {
    headers['Authorization'] = `Bearer ${token}`;
  }
  let sid: string | undefined;
  try {
    const user = JSON.parse(localStorage.getItem('leoned_user') || '{}');
    sid = user.schoolId || user.SchoolId || user.school?.id || user.school?._id || user.student?.schoolId || user.student?.SchoolId;
  } catch {}
  if (!sid && token) {
    try {
      let base64 = token.split('.')[1];
      base64 = base64.replace(/-/g, '+').replace(/_/g, '/');
      while (base64.length % 4) { base64 += '='; }
      const payload = JSON.parse(atob(base64));
      sid = payload.schoolId || payload.SchoolId || payload.school_id || payload.sid;
    } catch {}
  }
  if (sid) {
    headers['School-Id'] = sid;
  }
  return headers;
}

export function formatDate(dateString?: string): string {
  if (!dateString) return '—';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return '—';
  }
}

export function recordActivity(description: string, category: string, status: string = 'VERIFIED') {
  if (typeof window === 'undefined') return;
  try {
    const userStr = localStorage.getItem('leoned_user');
    const user = userStr ? JSON.parse(userStr) : {};
    const schoolId = user.schoolId || 'default';
    const newActivity = {
      id: Date.now() + Math.random(),
      date: new Date().toISOString(),
      description,
      category,
      status,
      userName: user.name || 'Admin',
    };
    const key = `leoned_local_activities_${schoolId}`;
    const localActivities = JSON.parse(localStorage.getItem(key) || '[]');
    localActivities.unshift(newActivity);
    localStorage.setItem(key, JSON.stringify(localActivities.slice(0, 20)));
  } catch (e) {
    console.error("Failed to record activity", e);
  }
}


let isRefreshing = false;
let refreshPromise: Promise<void> | null = null;

async function checkAndRefreshAuthToken() {
  if (typeof window === 'undefined') return;
  const expiry = localStorage.getItem('leoned_token_expiry');
  const refreshToken = localStorage.getItem('leoned_refresh_token');
  if (!expiry || !refreshToken) return;
  
  const expiryTime = new Date(expiry).getTime();
  const now = Date.now();
  
  // If expiring in less than 5 minutes
  if (expiryTime - now < 5 * 60 * 1000) {
    if (isRefreshing && refreshPromise) {
      await refreshPromise;
      return;
    }
    
    isRefreshing = true;
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh-token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (res.ok) {
          const data = await res.json();
          const r = data.data || data;
          if (r.token) localStorage.setItem('leoned_token', r.token);
          if (r.refreshToken) localStorage.setItem('leoned_refresh_token', r.refreshToken);
          if (r.tokenExpiry) localStorage.setItem('leoned_token_expiry', r.tokenExpiry);
        }
      } catch (err) {
        console.error("[API] Auto-refresh failed", err);
      } finally {
        isRefreshing = false;
        refreshPromise = null;
      }
    })();
    await refreshPromise;
  }
}

// Identical GET requests made close together (e.g. the sidebar and the page both loading the
// school) share one network call. Any write clears the cache so saved changes show at once.
const GET_SHARE_TTL_MS = 10000;
const sharedGets = new Map<string, { promise: Promise<Response>; expires: number }>();

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 60000): Promise<Response> {
  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    sharedGets.clear();
    return fetchFromNetwork(url, options, timeoutMs);
  }

  const now = Date.now();
  for (const [key, entry] of sharedGets) if (entry.expires <= now) sharedGets.delete(key);

  const auth = (options.headers as Record<string, string> | undefined)?.['Authorization'] || '';
  const key = `${auth}|${url}`;
  let entry = sharedGets.get(key);
  if (!entry) {
    entry = { promise: fetchFromNetwork(url, options, timeoutMs), expires: now + GET_SHARE_TTL_MS };
    sharedGets.set(key, entry);
    // Failed requests are not shared, so the next caller retries
    entry.promise.then(res => { if (!res.ok) sharedGets.delete(key); }, () => sharedGets.delete(key));
  }
  // Each caller gets its own copy of the response body
  return (await entry.promise).clone();
}

/** Fetch with timeout + automatic retry for cold-starting backends */
async function fetchFromNetwork(url: string, options: RequestInit = {}, timeoutMs = 60000): Promise<Response> {
  if (!url.includes('/auth/login') && !url.includes('/auth/refresh-token')) {
    await checkAndRefreshAuthToken();
    
    // Update the Authorization header if the token was refreshed
    if (options.headers && (options.headers as Record<string, string>)['Authorization']) {
      const newToken = localStorage.getItem('leoned_token');
      if (newToken) {
        (options.headers as Record<string, string>)['Authorization'] = `Bearer ${newToken}`;
      }
    }
  }

  const maxRetries = 1;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { cache: 'no-store', ...options, signal: controller.signal });
      clearTimeout(timer);
      return res;
    } catch (err: unknown) {
      clearTimeout(timer);
      lastError = err;

      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Request timed out. The server may be starting up — please try again in a moment.');
      }

      // On network error ("Failed to fetch"), retry once after a short delay
      if (attempt < maxRetries) {
        console.warn(`[API] Network error on attempt ${attempt + 1}, retrying in 2s...`, url);
        await new Promise(r => setTimeout(r, 2000));
        continue;
      }
    }
  }

  // If we exhausted retries, throw a helpful message
  const errMsg = lastError instanceof Error ? lastError.message : String(lastError);
  if (errMsg === 'Failed to fetch' || errMsg.includes('fetch')) {
    throw new Error('Could not reach the server. It may be starting up — please wait a moment and try again.');
  }
  throw lastError;
}

/** Error from a file download, carrying the HTTP status so callers can tell a locked card (403) apart. */
export class DownloadError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** GET a file (PDF or image) with the user's auth headers; failures throw a DownloadError with the server's message. */
async function fetchBlob(url: string, fallbackMessage: string): Promise<Blob> {
  const res = await fetchWithTimeout(url, { headers: getAuthHeaders() });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new DownloadError(body?.message || `${fallbackMessage} (${res.status})`, res.status);
  }
  return res.blob();
}

async function handleResponse<T>(res: Response): Promise<T> {
  const text = await res.text().catch(() => '');

  if (!res.ok) {
    // Automatically handle auth errors (unauthorized or session expired)
    if (res.status === 401 && !res.url.includes('/auth/login')) {
      if (typeof window !== 'undefined') {
        console.warn(`[API] Auth error ${res.status} on ${res.url}. Redirecting to login...`);
        localStorage.removeItem('leoned_token');
        localStorage.removeItem('leoned_refresh_token');
        localStorage.removeItem('leoned_user');
        window.location.href = '/login';
      }
    }

    let message = `API Error ${res.status}`;
    
    // Sanitize raw HTML error pages (like a 404 from Vercel/Express)
    if (text.trim().startsWith('<') || res.status === 404) {
      throw new Error(`Endpoint unavailable (HTTP ${res.status}).`);
    }

    try {
      const parsed = JSON.parse(text);
      // Extract the most useful error message from the response
      if (parsed.errors && typeof parsed.errors === 'object') {
        const errMessages = Object.entries(parsed.errors).map(([field, msgs]) => {
          const msgList = Array.isArray(msgs) ? msgs.join(', ') : String(msgs);
          return `${field}: ${msgList}`;
        });
        message = errMessages.join('. ') || JSON.stringify(parsed.errors);
      } else if (typeof parsed.message === 'string' && parsed.message) {
        message = parsed.message;
      } else if (typeof parsed.error === 'string' && parsed.error) {
        message = parsed.error;
      } else if (typeof parsed.title === 'string' && parsed.title) {
        message = parsed.title;
      } else if (text) {
        message = text;
      }
    } catch {
      message = text || message;
    }
    
    // Log the error for easier debugging in the console
    console.error(`[API Error] ${res.status} ${res.url}:`, message, '| Raw:', text);
    throw new Error(message);
  }

  if (!text) return {} as T;
  const parsed = JSON.parse(text);

  // Unwrap Node.js backend { success, message, data } envelope
  if (parsed && typeof parsed === 'object' && 'success' in parsed && 'data' in parsed) {
    return parsed.data as T;
  }

  return parsed as T;
}

// ─── Types ─────────────────────────────────────────────────────────────

export type Gender = 'Male' | 'Female' | 'Other';
export type StudentStatus = 'Active' | 'Graduated' | 'Archived' | 'Suspended' | 'Left';
export type SubscriptionPlan = 'Free' | 'Plus' | 'Premium';
export type TermNumber = 'First' | 'Second' | 'Third';
// Schools set their own grade labels (A, A1, B+, ...), so a grade is any short string
export type GradeLetter = string;

// Auth
export interface LoginRequest {
  email: string;
  password: string;
  role?: string;
}

export interface LoginResponse {
  token: string;
  refreshToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    schoolId?: string;
    schoolName?: string;
  };
}

export interface RegisterSchoolRequest {
  schoolName: string;
  adminName: string;
  email: string;
  password: string;
  phone?: string;
  address?: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// Student
export interface CreateStudentRequest {
  fullName: string;
  admissionNumber?: string;
  gender: Gender | '';
  dateOfBirth?: string;
  enrollmentDate?: string;
  classId?: string;
  nationality?: string;
  parentName?: string;
  parentPhone?: string;
  parentEmail?: string;
  parentRelationship?: string;
  parentAddress?: string;
  password?: string;
  bloodGroup?: string;
  arm?: string;
  imageFile?: File;
  guardianIdImage?: File;
}

export interface UpdateStudentRequest {
  fullName?: string;
  gender?: Gender;
  dateOfBirth?: string;
  classId?: string;
  parentName?: string;
  parentPhone?: string;
  parentEmail?: string;
  parentRelationship?: string;
  parentAddress?: string;
  password?: string;
  status?: StudentStatus;
  profilePictureUrl?: string;
}

export interface Student {
  id: string;
  fullName: string;
  admissionNumber?: string;
  gender: Gender;
  dateOfBirth?: string;
  classId?: string;
  className?: string;
  parentName?: string;
  parentPhone?: string;
  parentEmail?: string;
  parentRelationship?: string;
  parentAddress?: string;
  parent?: { passportUrl?: string } | null;
  password?: string;
  status: StudentStatus;
  enrolledAt?: string;
  systemEmail?: string;
  profilePictureUrl?: string;
}

// Teacher
export interface CreateTeacherRequest {
  fullName: string;
  email: string;
  phone?: string;
  password?: string;
  profilePictureUrl?: string;
}

export interface UpdateTeacherRequest {
  fullName?: string;
  phone?: string;
  profilePictureUrl?: string;
  staffNumber?: string;
}

export interface Teacher {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  isActive: boolean;
  createdAt?: string;
  imageUrl?: string;
  image?: string;
  profilePictureUrl?: string;
  staffNumber?: string;
  assignments?: TeacherAssignment[];
}

// Staff
export interface CreateStaffRequest {
  fullName: string;
  email: string;
  phone?: string;
  password?: string;
  role: string;
  profilePictureUrl?: string;
}

export interface UpdateStaffRequest {
  fullName?: string;
  phone?: string;
  role?: string;
  profilePictureUrl?: string;
}

export interface Staff {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: string;
  staffNumber?: string;
  isActive: boolean;
  createdAt?: string;
  imageUrl?: string;
  image?: string;
  profilePictureUrl?: string;
}

export interface TeacherAssignment {
  id: string;
  subjectId: string;
  subjectName?: string;
  classId: string;
  className?: string;
}

export interface AssignTeacherRequest {
  subjectId: string;
  classId: string;
}

// Class
export interface CreateClassRequest {
  name: string;
  arm?: string;
  academicSessionId?: string;
}

export interface UpdateClassRequest {
  name?: string;
  arm?: string;
  academicSessionId?: string;
  formTeacherId?: string;
}

export interface SchoolClass {
  id: string;
  schoolId: string;
  academicSessionId?: string;
  academicSessionName?: string | null;
  name: string;
  arm?: string;
  capacity?: number;
  studentCount?: number;
  presentCount?: number;
  subjects?: string[] | { id: string; name: string }[];
  formTeacherId?: string;
  formTeacherName?: string;
  createdAt: string;
  updatedAt: string;
}

/** "JSS1 (A) — 2025/2026": the session tells apart same-named classes from different sessions */
export function classLabel(c: { name?: string; className?: string; arm?: string | null; academicSessionName?: string | null }) {
  const base = `${c.name || c.className || ''}${c.arm ? ` (${c.arm})` : ''}`;
  return c.academicSessionName ? `${base} — ${c.academicSessionName}` : base;
}

export interface AssignSubjectsToClassRequest {
  subjectIds: string[];
}

// Subject
export interface CreateSubjectRequest {
  name: string;
}

export interface UpdateSubjectRequest {
  name: string;
}

export interface Subject {
  id: string;
  name: string;
}

// Academic Session
export interface CreateSessionRequest {
  name: string;
  startDate: string;
  endDate: string;
}

export interface CreateTermRequest {
  termNumber: TermNumber;
  startDate: string;
  endDate: string;
}

export interface AcademicSession {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  terms?: Term[];
}

export interface Term {
  id: string;
  termNumber: TermNumber;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

// Dashboard
export interface DashboardStats {
  totalStudents?: number;
  totalTeachers?: number;
  maxStudents?: number;
  maxTeachers?: number;
  totalClasses?: number;
  totalSubjects?: number;
  activeStudents?: number;
  pendingResults?: number;
  currentSession?: string;
  currentTerm?: string;
  termProgress?: number;
  recentActivities?: DashboardActivity[];
  [key: string]: unknown;
}

export interface DashboardActivity {
  id: string | number;
  date: string;
  description: string;
  category: string;
  status: string;
  userName?: string;
}

// Score types
export interface EnterScoreRequest {
  studentId: string;
  subjectId: string;
  classId: string;
  termId: string;
  academicSessionId: string;
  firstCA?: number | null;
  secondCA?: number | null;
  exam?: number | null;
  remark?: string;
}

export interface BulkScoreEntry {
  studentId: string;
  firstCA?: number | null;
  secondCA?: number | null;
  exam?: number | null;
  /** Marks keyed by assessment part (null = not entered); used instead of firstCA/secondCA/exam */
  componentScores?: Record<string, number | null>;
  remark?: string;
}

/** One part of a subject's 100 marks, e.g. { key: "p_1a2b", name: "Project", maxScore: 10 } */
export interface AssessmentPart {
  key: string;
  name: string;
  maxScore: number;
}

export interface BulkEnterScoresRequest {
  subjectId: string;
  classId: string;
  termId: string;
  academicSessionId: string;
  scores: BulkScoreEntry[];
}

// Result types
export interface SubmitResultsRequest {
  teacherComment?: string;
}

export interface ApproveResultsRequest {
  approve: boolean;
  adminComment?: string;
}

// Grading types
export interface GradingRule {
  grade: GradeLetter;
  minScore: number;
  maxScore: number;
  remark?: string;
  classId?: string | null;
  /** Where the rules came from: the class's own scale, the school-wide one, or the built-in defaults */
  source?: 'class' | 'school' | 'default';
}

export interface SetGradingRulesRequest {
  /** Omit for the school-wide scale; a class id sets that class's own scale */
  classId?: string | null;
  rules: GradingRule[];
}

// Fee types
export interface RecordFeeRequest {
  studentId: string;
  termId: string;
  academicSessionId: string;
  amountDue: number;
  amountPaid: number;
}

// School types
export interface UpdateSchoolRequest {
  name?: string;
  address?: string;
  motto?: string;
  contactEmail?: string;
  contactPhone?: string;
  logoUrl?: string;
  /** Merged into the stored theme by the server, so any part can be sent alone */
  schoolTheme?: {
    primaryColor?: string;
    secondaryColor?: string;
    accentColor?: string;
    font?: string;
    /** Festive season decorations (1 Dec - 6 Jan) */
    festive?: "auto" | "off";
  };
  bankAccountName?: string;
  bankName?: string;
  bankAccountNumber?: string;
  principalName?: string;
  principalSignatureUrl?: string;
  schoolStampUrl?: string;
  notificationSettings?: {
    attendance: { enabled: boolean; notifyOn: string[] };
  };
  attendanceCheckOutEnabled?: boolean;
  staffLateEnabled?: boolean;
  staffLateAfter?: string;
  staffWorkDays?: number[];
  timeZone?: string;
}

// Paginated response wrapper (kept for backward compat, but new backend returns arrays)
export interface PaginatedResponse<T> {
  items: T[];
  data?: T[];
  totalCount?: number;
  totalPages?: number;
  pageNumber?: number;
  pageSize?: number;
  [key: string]: unknown;
}

// ─── API Functions ─────────────────────────────────────────────────────

export interface CreateSuperAdminRequest {
  name: string;
  email: string;
  password: string;
  secretKey: string;
}

// Auth
export const authApi = {
  login: async (data: LoginRequest): Promise<LoginResponse> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<LoginResponse>(res);
  },

  logout: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  register: async (data: RegisterSchoolRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  createSuperAdmin: async (data: CreateSuperAdminRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/create-super-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  refreshToken: async (data: RefreshTokenRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/refresh-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  changePassword: async (data: ChangePasswordRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/change-password`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  forgotPassword: async (data: { email: string }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  resetPassword: async (data: { token: string; newPassword: string }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  verifyOtp: async (data: { email: string; otp: string }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  resendOtp: async (data: { email: string }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/auth/resend-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
};

export interface ScoreSnapshot {
  componentScores: Record<string, number | null>;
  total: number;
  grade: string;
}

export interface ScoreCorrectionEntry {
  id: string;
  studentName: string;
  subjectName: string;
  changedByName: string;
  before: ScoreSnapshot;
  after: ScoreSnapshot;
  reason: string;
  createdAt: string;
}

export interface RevisionHistoryItem {
  id: string;
  classId: string;
  className: string;
  formTeacherName: string | null;
  termId: string;
  termName: string | null;
  sessionName: string | null;
  /** Null for send-backs made before they were recorded */
  requestedByName: string | null;
  note: string;
  requestedAt: string;
  resubmittedAt: string | null;
  approvedAt: string | null;
  state: 'waiting' | 'resubmitted' | 'approved';
}

// Dashboard
export const dashboardApi = {
  getSchoolDashboard: async (): Promise<DashboardStats> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/dashboard/school`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<DashboardStats>(res);
  },

  getSuperAdminDashboard: async (): Promise<DashboardStats> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/dashboard/superadmin`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<DashboardStats>(res);
  },

  getTeacherDashboard: async (): Promise<DashboardStats> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/dashboard/teacher`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<DashboardStats>(res);
  },

  getStudentDashboard: async (): Promise<DashboardStats> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/dashboard/student`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<DashboardStats>(res);
  },

  getBursarDashboard: async (): Promise<DashboardStats> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/dashboard/bursar`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<DashboardStats>(res);
  },
};

export const uploadToCloudinary = async (file: File): Promise<string> => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only JPG and PNG images are allowed for upload.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', 'leoned_uploads');
  formData.append('cloud_name', 'dvjy4jjxf');

  const response = await fetch('https://api.cloudinary.com/v1_1/dvjy4jjxf/image/upload', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    console.error('Cloudinary upload failed:', errData);
    throw new Error('Failed to upload image to Cloudinary');
  }

  const data = await response.json();
  const optimizedUrl = data.secure_url.replace('/upload/', '/upload/f_auto,q_auto/');
  return optimizedUrl;
};

// Students
export const studentApi = {
  getAll: async (schoolId?: string): Promise<Student[]> => {
    const headers = { ...getAuthHeaders() } as Record<string, string>;
    if (schoolId) {
      headers['School-Id'] = schoolId;
    }
    // all=true returns every student (pageSize=1000 used to cut bigger schools off silently)
    const res = await fetchWithTimeout(`${API_BASE_URL}/student?all=true`, {
      headers,
    });
    const data = await handleResponse<Student[] | PaginatedResponse<Student>>(res);
    if (Array.isArray(data)) return data;
    return data.items || data.data || [];
  },

  // Every student with just the basics (id, name, admission no., class, gender, status, photo),
  // for lists and pickers that don't need parent or login details
  getSummaries: async (): Promise<Student[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/student?all=true&view=summary`, {
      headers: getAuthHeaders(),
    });
    const data = await handleResponse<Student[] | PaginatedResponse<Student>>(res);
    if (Array.isArray(data)) return data;
    return data.items || data.data || [];
  },

  // Number of students, without downloading them
  count: async (): Promise<number> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/student?pageSize=1&view=summary`, {
      headers: getAuthHeaders(),
    });
    const data = await handleResponse<Student[] | PaginatedResponse<Student>>(res);
    if (Array.isArray(data)) return data.length;
    return Number(data.totalCount ?? (data.items || data.data || []).length);
  },

  getById: async (id: string): Promise<Student> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/student/${id}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<Student>(res);
  },

  create: async (data: CreateStudentRequest): Promise<Student> => {
    const cleanData: Record<string, unknown> = {};
    
    if (data.imageFile) {
      try { cleanData.profilePictureUrl = await uploadToCloudinary(data.imageFile); } catch (e) { console.error(e); }
    }
    if (data.guardianIdImage) {
      try { cleanData.parentPassportUrl = await uploadToCloudinary(data.guardianIdImage); } catch (e) { console.error(e); }
    }

    // Strip out empty strings, undefined, and null before sending
    Object.entries(data).forEach(([key, value]) => {
      if (key === 'imageFile' || key === 'guardianIdImage') return; // handle files separately
      if (value !== undefined && value !== null && value !== '') {
        cleanData[key] = value;
      }
    });

    const res = await fetchWithTimeout(`${API_BASE_URL}/student`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(cleanData),
    });
    
    const result = await handleResponse<Student>(res);
    
    // NOTE: Image upload is temporarily disabled as we need backend confirmation
    // on how images should be handled (e.g. separate endpoint vs base64)
    
    recordActivity(`Enrolled student: ${data.fullName}`, 'Student Registry', 'VERIFIED');
    return result;
  },

  update: async (id: string, data: UpdateStudentRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/student/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  uploadImage: async (id: string, file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);
    
    const res = await fetchWithTimeout(`${API_BASE_URL}/student/${id}/image`, {
      method: 'POST',
      headers: getAuthHeadersMultipart(),
      body: formData,
    });
    const data = await handleResponse<{ imageUrl: string }>(res);
    return data.imageUrl;
  },

  delete: async (id: string): Promise<void> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/student/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  resetPassword: async (id: string, newPassword: string): Promise<void> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/student/${id}/reset-password`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ newPassword }),
    });
    return handleResponse(res);
  },

  search: async (q: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/student/search?q=${encodeURIComponent(q)}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<Student[]>(res);
  },

  // Locked (403) until the card is paid for this session
  downloadIdCardPdf: (id: string): Promise<Blob> =>
    fetchBlob(`${API_BASE_URL}/student/${id}/idcard/pdf`, 'Failed to download ID card'),
};

// Attendance
export interface ScanResult {
  event: 'CheckIn' | 'CheckOut' | 'Marked' | 'AlreadyCheckedIn' | 'AlreadyCheckedOut' | 'NotCheckedIn';
  studentName: string;
  time?: string;
  checkInAt?: string;
  checkOutAt?: string;
}

export interface ClassAttendanceSummary {
  classId: string;
  className: string;
  formTeacherName: string | null;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  markedCount: number;
  unmarkedCount: number;
  attendancePercentage: number;
}

export interface DailyAttendanceSummary {
  date: string;
  totalClasses: number;
  overallTotalStudents: number;
  overallPresentCount: number;
  overallAbsentCount: number;
  overallLateCount: number;
  overallAttendancePercentage: number;
  classes: ClassAttendanceSummary[];
}

export interface ClassAttendanceSheet {
  classId: string;
  className: string;
  date: string;
  records: { studentId: string; fullName: string; admissionNumber: string; profilePictureUrl: string; status: 'Present' | 'Absent' | 'Late' | null; remarks: string; checkInAt: string | null; checkOutAt: string | null }[];
}

export const attendanceApi = {
  // School-wide student attendance for a day, per class (admin)
  getDailySummary: async (date: string): Promise<DailyAttendanceSummary> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/attendance/daily-summary?date=${date}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<DailyAttendanceSummary>(res);
  },
  recordDailyAttendance: async (classId: string, date: string, records: { studentId: string; status: 'Present' | 'Absent' | 'Late'; remarks?: string }[]) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/attendance/class/${classId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ date, records }),
    });
    return handleResponse(res);
  },
  getClassAttendance: async (classId: string, date: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/attendance/class/${classId}?date=${date}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  getStudentAttendance: async (studentId: string, termId?: string) => {
    const url = termId 
      ? `${API_BASE_URL}/attendance/student/${studentId}?termId=${termId}`
      : `${API_BASE_URL}/attendance/student/${studentId}`;
    const res = await fetchWithTimeout(url, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  getMyAttendance: async (termId?: string) => {
    const url = termId 
      ? `${API_BASE_URL}/attendance/my-record?termId=${termId}`
      : `${API_BASE_URL}/attendance/my-record`;
    const res = await fetchWithTimeout(url, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  getMyFormClasses: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/attendance/my-form-classes`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  
  // event says what the scan did: CheckIn / CheckOut when the school uses check-out, otherwise Marked.
  // mode forces a check-in or check-out (attendance officer buttons); omit it for automatic behaviour.
  // qr: the raw text the camera read, so the server can check the card is genuine; omit for typed numbers
  scanIdCard: async (admissionNumber: string, date: string, status: 'Present' | 'Absent' | 'Late', remarks?: string, mode?: 'checkIn' | 'checkOut', qr?: string): Promise<ScanResult> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/attendance/scan`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ admissionNumber, date, status, remarks, ...(mode ? { mode } : {}), ...(qr !== undefined ? { qr } : {}) }),
    });
    return handleResponse<ScanResult>(res);
  },
};

// Staff attendance: teachers, bursars and attendance officers
export type StaffAttendanceStatus = 'Present' | 'Late' | 'Absent' | 'Excused';
/** NotIn: expected today but not checked in yet. DayOff: not a working day. NoRecord: before attendance was taken for them. */
export type StaffDayState = StaffAttendanceStatus | 'NotIn' | 'DayOff' | 'NoRecord';

export interface StaffMember {
  userId: string;
  fullName: string;
  role: string;
  staffNumber: string;
  profilePictureUrl: string;
  joinedOn: string;
}

export interface StaffScanResult {
  event: 'CheckIn' | 'CheckOut' | 'AlreadyCheckedIn' | 'AlreadyCheckedOut' | 'NotCheckedIn';
  staffName: string;
  role: string;
  staffNumber: string;
  status?: StaffAttendanceStatus;
  time?: string;
  checkInAt?: string;
  checkOutAt?: string;
}

export interface StaffRegister {
  date: string;
  today: string;
  isWorkingDay: boolean;
  dayOffReason: string | null;
  checkOutEnabled: boolean;
  lateEnabled: boolean;
  lateAfter: string;
  summary: { total: number; present: number; late: number; absent: number; excused: number; notIn: number };
  staff: (StaffMember & { status: StaffDayState; checkInAt: string | null; checkOutAt: string | null; remarks: string })[];
}

export interface StaffAttendanceHistory {
  staff: StaffMember;
  from: string;
  to: string;
  totals: { workingDays: number; present: number; late: number; absent: number; excused: number; attendanceRate: number | null };
  days: { date: string; isWorkingDay: boolean; dayOffReason: string | null; status: StaffDayState; checkInAt: string | null; checkOutAt: string | null; remarks: string }[];
}

export interface SchoolDayOff {
  id: string;
  date: string;
  reason: string;
}

const rangeQuery = (from?: string, to?: string) => {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const query = params.toString();
  return query ? `?${query}` : '';
};

export const staffAttendanceApi = {
  // mode forces a check-in or check-out; omit it to follow the school's check-out setting
  scan: async (staffNumber: string, date: string, mode?: 'checkIn' | 'checkOut', qr?: string): Promise<StaffScanResult> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/staff-attendance/scan`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ staffNumber, date, ...(mode ? { mode } : {}), ...(qr !== undefined ? { qr } : {}) }),
    });
    return handleResponse<StaffScanResult>(res);
  },
  getRegister: async (date?: string): Promise<StaffRegister> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/staff-attendance${date ? `?date=${date}` : ''}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<StaffRegister>(res);
  },
  mark: async (date: string, records: { userId: string; status: StaffAttendanceStatus; remarks?: string }[]) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/staff-attendance/mark`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ date, records }),
    });
    return handleResponse(res);
  },
  clear: async (userId: string, date: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/staff-attendance/clear`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ userId, date }),
    });
    return handleResponse(res);
  },
  getHistory: async (userId: string, from?: string, to?: string): Promise<StaffAttendanceHistory> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/staff-attendance/staff/${userId}/history${rangeQuery(from, to)}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<StaffAttendanceHistory>(res);
  },
  getMyHistory: async (from?: string, to?: string): Promise<StaffAttendanceHistory> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/staff-attendance/me${rangeQuery(from, to)}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<StaffAttendanceHistory>(res);
  },
  getDaysOff: async (from?: string, to?: string): Promise<SchoolDayOff[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/staff-attendance/days-off${rangeQuery(from, to)}`, {
      headers: getAuthHeaders(),
    });
    const data = await handleResponse<SchoolDayOff[]>(res);
    return Array.isArray(data) ? data : [];
  },
  addDayOff: async (date: string, reason?: string): Promise<SchoolDayOff> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/staff-attendance/days-off`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ date, reason }),
    });
    return handleResponse<SchoolDayOff>(res);
  },
  removeDayOff: async (id: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/staff-attendance/days-off/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  // ID cards for any staff member or school admin, by user ID; locked (403) until paid for this session
  downloadIdCardPdf: (userId: string): Promise<Blob> =>
    fetchBlob(`${API_BASE_URL}/staff-attendance/staff/${userId}/idcard/pdf`, 'Failed to download staff ID card'),
};

// Teachers
export const teacherApi = {
  getAll: async (schoolId?: string): Promise<Teacher[]> => {
    const headers = { ...getAuthHeaders() } as Record<string, string>;
    if (schoolId) {
      headers['School-Id'] = schoolId;
    }
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher?pageSize=1000`, {
      headers,
    });
    const data = await handleResponse<Teacher[] | PaginatedResponse<Teacher>>(res);
    if (Array.isArray(data)) return data;
    return data.items || data.data || [];
  },

  getById: async (id: string): Promise<Teacher> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher/${id}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<Teacher>(res);
  },

  sendClassBroadcast: async (data: { targetClassId: string; title: string; content: string; category: string }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher-portal/class-broadcast`, {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },


  create: async (data: CreateTeacherRequest): Promise<Teacher> => {
    // Backend only accepts JSON for teacher creation — no image upload endpoint exists yet
    const payload: Record<string, string> = {
      fullName: data.fullName,
      email: data.email,
    };
    if (data.phone && data.phone.trim()) payload.phone = data.phone.trim();
    if (data.password && data.password.trim()) payload.password = data.password.trim();

    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    const result = await handleResponse<Teacher>(res);
    recordActivity(`Registered teacher: ${data.fullName}`, 'Staff Directory', 'VERIFIED');
    return result;
  },

  update: async (id: string, data: UpdateTeacherRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<Teacher>(res);
  },

  updateStatus: async (id: string, isActive: boolean) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher/${id}/status`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ isActive }),
    });
    return handleResponse(res);
  },

  uploadImage: async (id: string, file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher/${id}/image`, {
      method: 'POST',
      headers: getAuthHeadersMultipart(),
      body: formData,
    });
    return handleResponse(res);
  },

  assign: async (id: string, data: AssignTeacherRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher/${id}/assign`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  removeAssignment: async (assignmentId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher/assignment/${assignmentId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  // Locked (403) until the card is paid for this session
  downloadIdCardPdf: (id: string): Promise<Blob> =>
    fetchBlob(`${API_BASE_URL}/teacher/${id}/idcard/pdf`, 'Failed to download staff ID card'),
};

// Classes
export const classApi = {
  getAll: async () => {
    let sid = "";
    if (typeof window !== 'undefined') {
      try {
        const user = JSON.parse(localStorage.getItem('leoned_user') || '{}');
        sid = user.schoolId || user.SchoolId || user.school?.id || user.school?._id || "";
      } catch {}
    }
    const url = sid ? `${API_BASE_URL}/class?schoolId=${sid}&SchoolId=${sid}` : `${API_BASE_URL}/class`;
    
    const res = await fetchWithTimeout(url, {
      headers: getAuthHeaders(),
    });
    const data = await handleResponse<SchoolClass[] | PaginatedResponse<SchoolClass>>(res);
    if (Array.isArray(data)) return data;
    return data.items || data.data || [];
  },

  getById: async (id: string): Promise<SchoolClass> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/class/${id}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<SchoolClass>(res);
  },

  create: async (data: CreateClassRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/class`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const result = await handleResponse(res);
    recordActivity(`Created class: ${data.name} ${data.arm ? '(' + data.arm + ')' : ''}`, 'Academic Flow', 'VERIFIED');
    return result;
  },

  update: async (id: string, data: UpdateClassRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/class/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  delete: async (id: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/class/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  assignSubjects: async (id: string, data: AssignSubjectsToClassRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/class/${id}/subjects`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
};

// Subjects
export const subjectApi = {
  getAll: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/subject`, {
      headers: getAuthHeaders(),
    });
    const data = await handleResponse<Subject[] | PaginatedResponse<Subject>>(res);
    if (Array.isArray(data)) return data;
    return data.items || data.data || [];
  },

  create: async (data: CreateSubjectRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/subject`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const result = await handleResponse(res);
    recordActivity(`Created curriculum subject: ${data.name}`, 'Academic Flow', 'VERIFIED');
    return result;
  },

  update: async (id: string, data: UpdateSubjectRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/subject/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  delete: async (id: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/subject/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
};

// Academic Sessions
export const sessionApi = {
  getAll: async (): Promise<AcademicSession[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/academicsession`, {
      headers: getAuthHeaders(),
    });
    const data = await handleResponse<AcademicSession[] | Record<string, unknown>>(res);
    if (Array.isArray(data)) return data;
    return ((data as Record<string, unknown>)?.data || (data as Record<string, unknown>)?.items || data) as AcademicSession[];
  },

  create: async (data: CreateSessionRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/academicsession`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  setCurrent: async (id: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/academicsession/${id}/current`, {
      method: 'PUT',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  addTerm: async (sessionId: string, data: CreateTermRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/academicsession/${sessionId}/terms`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  setCurrentTerm: async (termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/academicsession/terms/${termId}/current`, {
      method: 'PUT',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  update: async (id: string, data: Partial<CreateSessionRequest>) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/academicsession/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  updateTerm: async (termId: string, data: Partial<CreateTermRequest>) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/academicsession/terms/${termId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  delete: async (id: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/academicsession/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
};

// Schools (for superadmin)
export const schoolApi = {
  getAll: async (): Promise<unknown[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/school`, {
      headers: getAuthHeaders(),
    });
    const data = await handleResponse<any>(res);
    if (Array.isArray(data)) return data;
    if (data && typeof data === 'object') {
      return data.items || data.data || data.schools || data.recentSchools || data.latestSchools || [];
    }
    return [];
  },

  register: async (data: RegisterSchoolRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/school/register`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const result = await handleResponse(res);
    recordActivity(`Onboarded new institution: ${data.schoolName}`, 'Platform Admin', 'VERIFIED');
    return result;
  },

  getById: async (id: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/school/${id}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  update: async (id: string, data: UpdateSchoolRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/school/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const result = await handleResponse(res);
    recordActivity(`Updated school profile details`, 'Platform Admin', 'VERIFIED');
    return result;
  },


  resetAdminPassword: async (id: string, newPassword?: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/school/${id}/reset-admin-password`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(newPassword ? { newPassword } : {}),
    });
    return handleResponse(res);
  },

  toggleStatus: async (id: string, isActive: boolean) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/school/${id}/status`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ 
        isActive,
        status: isActive ? 'active' : 'Suspended'
      }),
    });
    const result = await handleResponse(res);
    recordActivity(`Toggled school status to ${isActive ? 'Active' : 'Suspended'}`, 'Platform Admin', 'VERIFIED');
    return result;
  },
};

// Scores
export const scoreApi = {
  enter: async (data: EnterScoreRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/score/enter`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        subjectId: data.subjectId,
        classId: data.classId,
        termId: data.termId,
        academicSessionId: data.academicSessionId,
        scores: [{
          studentId: data.studentId,
          firstCA: data.firstCA || 0,
          secondCA: data.secondCA || 0,
          exam: data.exam || 0,
          remark: data.remark || ""
        }]
      }),
    });
    return handleResponse(res);
  },

  bulkEnter: async (data: BulkEnterScoresRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/score/bulk-enter`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        subjectId: data.subjectId,
        classId: data.classId,
        termId: data.termId,
        academicSessionId: data.academicSessionId,
        scores: data.scores.map(s => s.componentScores
          ? { studentId: s.studentId, componentScores: s.componentScores, remark: s.remark || "" }
          : {
            studentId: s.studentId,
            firstCA: s.firstCA || 0,
            secondCA: s.secondCA || 0,
            exam: s.exam || 0,
            remark: s.remark || ""
          })
      }),
    });
    const result = await handleResponse(res);
    recordActivity(`Recorded academic scores for class`, 'Grading', 'VERIFIED');
    return result;
  },

  /** School admin: correct one score while the class is sent back for revision. A reason is required. */
  adminCorrect: async (data: { scoreId: string; componentScores: Record<string, number | null>; reason: string }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/score/admin-correct`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<{ scoreId: string; before: ScoreSnapshot; after: ScoreSnapshot }>(res);
  },

  /** School admin: the corrections log for a class and term, newest first */
  getCorrections: async (classId: string, termId: string): Promise<ScoreCorrectionEntry[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/score/corrections/${classId}/${termId}`, {
      headers: getAuthHeaders(),
      cache: 'no-store',
    });
    const body = await handleResponse<ScoreCorrectionEntry[]>(res);
    return Array.isArray(body) ? body : [];
  },

  getScoresheet: async (classId: string, subjectId: string, termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/score/class/${classId}/subject/${subjectId}/term/${termId}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  getStudentScores: async (studentId: string, termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/score/student/${studentId}/term/${termId}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
};

// Results
export const resultApi = {
  compute: async (classId: string, termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/compute/${classId}/${termId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  submit: async (classId: string, termId: string, data?: SubmitResultsRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/submit/${classId}/${termId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data || {}),
    });
    return handleResponse(res);
  },

  approve: async (classId: string, termId: string, data: ApproveResultsRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/approve/${classId}/${termId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const result = await handleResponse(res);
    recordActivity(`Approved term results for class`, 'Approvals', 'VERIFIED');
    return result;
  },

  publish: async (classId: string, termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/publish/${classId}/${termId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    const result = await handleResponse(res);
    recordActivity(`Published term results for class`, 'Approvals', 'VERIFIED');
    return result;
  },

  getClassResults: async (classId: string, termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/class/${classId}/term/${termId}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  getStudentResults: async (studentId: string, termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/student/${studentId}/term/${termId}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  getApprovedTermResults: async (termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/approved/term/${termId}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  getApprovedClassResults: async (classId: string, termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/approved/class/${classId}/term/${termId}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  getMyResults: async (termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/my/term/${termId}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  /** Classes the school's admins sent back to form teachers, newest first */
  getRevisionHistory: async (termId?: string): Promise<RevisionHistoryItem[]> => {
    const q = termId ? `?termId=${encodeURIComponent(termId)}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/revisions${q}`, {
      headers: getAuthHeaders(),
    });
    const body = await handleResponse<any>(res);
    return (body?.data?.items ?? body?.items ?? []) as RevisionHistoryItem[];
  },

  getPendingApprovalsCount: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/approvals/pending-count`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<{ data?: { count: number } }>(res);
  },

  updateMetadata: async (resultId: string, data: any) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/metadata/${resultId}`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  toggleEditing: async (classId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/toggle-editing/${classId}`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  getEditingStatus: async (classId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/result/editing-status/${classId}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
};

// Report Cards
export const reportCardApi = {
  getData: async (studentId: string, termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/reportcard/${studentId}/${termId}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  downloadPdf: async (studentId: string, termId: string): Promise<Blob> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/reportcard/${studentId}/${termId}/pdf`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error(`Failed to download report card PDF (${res.status})`);
    return res.blob();
  },

  downloadMyPdf: async (termId: string): Promise<Blob> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/reportcard/my/${termId}/pdf`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error(`Failed to download report card PDF (${res.status})`);
    return res.blob();
  },
};

// Grading
export interface GradingGuideStatus {
  show: boolean;
  dismissed: boolean;
  hasGradingScale: boolean;
  hasScoreBreakdown: boolean;
}

export const gradingApi = {
  setRules: async (data: SetGradingRulesRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/grading/rules`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // With a classId: the scale that applies to that class (its own, else the school-wide one)
  getRules: async (classId?: string): Promise<GradingRule[]> => {
    const query = classId ? `?classId=${encodeURIComponent(classId)}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/grading/rules${query}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<GradingRule[]>(res);
  },

  // Classes that have their own scale instead of the school-wide one
  getClassOverrides: async (): Promise<{ classId: string; ruleCount: number }[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/grading/rules/classes`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<{ classId: string; ruleCount: number }[]>(res);
  },

  // Put a class back on the school-wide scale
  clearClassRules: async (classId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/grading/rules/classes/${encodeURIComponent(classId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Whether admins should see the "set up grading" banner on the dashboard
  getGuide: async (): Promise<GradingGuideStatus> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/grading/guide`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<GradingGuideStatus>(res);
  },

  // Hide the banner for every admin at the school
  dismissGuide: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/grading/guide/dismiss`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
};

// Score breakdowns (how a subject's 100 marks are split into parts)
export const assessmentApi = {
  // With a classId: the breakdown that class is set up with (its own, else the school-wide one)
  getConfig: async (classId?: string): Promise<{ parts: AssessmentPart[]; source: 'class' | 'school' | 'default' }> => {
    const query = classId ? `?classId=${encodeURIComponent(classId)}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/assessment/components${query}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // Omit classId for the school-wide breakdown; parts must add up to 100
  setConfig: async (data: { classId?: string | null; components: { key?: string; name: string; maxScore: number }[] }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/assessment/components`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  getClassOverrides: async (): Promise<{ classId: string; partCount: number }[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/assessment/components/classes`, {
      headers: getAuthHeaders(),
    });
    return handleResponse<{ classId: string; partCount: number }[]>(res);
  },

  // Put a class back on the school-wide breakdown
  clearClassConfig: async (classId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/assessment/components/classes/${encodeURIComponent(classId)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  // The breakdown scores are entered in for a class and term; frozen once the class has scores that term
  getLayout: async (classId: string, termId: string): Promise<{ parts: AssessmentPart[]; frozen: boolean }> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/assessment/layout?classId=${encodeURIComponent(classId)}&termId=${encodeURIComponent(termId)}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
};

// Fees (student-facing endpoints)
export const feeApi = {
  record: async (data: RecordFeeRequest) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/fee/upload-receipt`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const result = await handleResponse(res);
    recordActivity(`Uploaded fee payment receipt of ₦${data.amountPaid.toLocaleString()}`, 'Financials', 'VERIFIED');
    return result;
  },

  getMyStatus: async (termId?: string) => {
    const qs = termId ? `?termId=${termId}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/fee/my-status${qs}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },

  downloadReceiptPdf: async (paymentId: string): Promise<Blob> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/fee/receipt/${paymentId}/pdf`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error(`Failed to download fee receipt (${res.status})`);
    return res.blob();
  },
};

export interface FeeStructure {
  id: string;
  name: string;
  amount: number;
  type: 'base' | 'custom';
  applicableLevels: string[]; // e.g. ["JSS 1", "JSS 2"]
  accountName?: string;
  bankName?: string;
  accountNumber?: string;
}

export interface FeeTermSummary {
  termId: string;
  termName: string;
  sessionName: string;
  studentsCount: number;
  clearedCount: number;
  totalExpected: number;
  totalCollected: number;
  totalOutstanding: number;
  collectionRate: number;
}

export const feeStructureApi = {
  getStructures: async (): Promise<FeeStructure[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/fee-structure`, { headers: getAuthHeaders() });
    const data = await handleResponse<FeeStructure[]>(res);
    return Array.isArray(data) ? data : [];
  },
  createStructure: async (data: Omit<FeeStructure, 'id'>): Promise<FeeStructure> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/fee-structure`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ name: data.name, amount: data.amount, type: data.type, applicableLevels: data.applicableLevels }),
    });
    return handleResponse<FeeStructure>(res);
  },
  updateStructure: async (id: string, data: Partial<FeeStructure>): Promise<FeeStructure> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/fee-structure/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ name: data.name, amount: data.amount, type: data.type, applicableLevels: data.applicableLevels }),
    });
    return handleResponse<FeeStructure>(res);
  },
  deleteStructure: async (id: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/fee-structure/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  // Map of studentId -> array of FeeStructure IDs
  getStudentCustomFees: async (): Promise<Record<string, string[]>> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/fee-structure/student-custom-fees`, { headers: getAuthHeaders() });
    const data = await handleResponse<Record<string, string[]>>(res);
    return data && typeof data === 'object' ? data : {};
  },
  saveStudentCustomFees: async (studentId: string, feeIds: string[]) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/fee-structure/student-custom-fees/${studentId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ feeStructureIds: feeIds }),
    });
    return handleResponse(res);
  },
  // Fees that apply to the logged-in student (student portal)
  getMyFees: async (): Promise<{ fees: FeeStructure[]; total: number }> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/fee-structure/my-fees`, { headers: getAuthHeaders() });
    return handleResponse<{ fees: FeeStructure[]; total: number }>(res);
  },
  // Expected, collected and outstanding totals for a term (current term when omitted)
  getTermSummary: async (termId?: string): Promise<FeeTermSummary> => {
    const qs = termId ? `?termId=${termId}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/fee-structure/term-summary${qs}`, { headers: getAuthHeaders() });
    return handleResponse<FeeTermSummary>(res);
  },
  // Fee setup used to live only in this browser's storage; read it once so it can be imported
  getLegacyLocalData: (): { structures: FeeStructure[]; customFees: Record<string, string[]> } | null => {
    if (typeof window === 'undefined') return null;
    try {
      const structures = JSON.parse(localStorage.getItem('mock_fee_structures') || '[]');
      const customFees = JSON.parse(localStorage.getItem('mock_student_custom_fees') || '{}');
      return Array.isArray(structures) && structures.length > 0 ? { structures, customFees } : null;
    } catch {
      return null;
    }
  },
  clearLegacyLocalData: () => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem('mock_fee_structures');
    localStorage.removeItem('mock_student_custom_fees');
  },
};

// Global Users (for superadmin) — NOTE: /api/auth/admins endpoint was removed in Node.js backend
// Falling back to schoolApi.getAll() which returns schools with admin info
export const userApi = {
  getAllAdmins: async () => {
    // The dedicated admins endpoint no longer exists in the new backend.
    // We use the schools list as a proxy — each school has admin info attached.
    const schools = await schoolApi.getAll();
    return schools;
  },
};

// Announcement Types
export interface Announcement {
  id: string;
  title: string;
  content: string;
  audience?: 'All' | 'Students' | 'Teachers' | 'Class' | 'Parents' | 'SpecificUser';
  targetClassId?: string;
  targetUserId?: string;
  createdAt?: string;
  updatedAt?: string;
  schoolId?: string;
}

export interface CreateAnnouncementRequest {
  title: string;
  content: string;
  audience?: 'All' | 'Students' | 'Teachers' | 'Class' | 'Parents' | 'SpecificUser';
  targetClassId?: string;
  targetUserId?: string;
}

// Announcements API
export const announcementApi = {
  getAll: async (params?: { audience?: string; all?: boolean; pageNumber?: number; pageSize?: number }): Promise<Announcement[]> => {
    let url = `${API_BASE_URL}/announcement`;
    if (params) {
      const q = new URLSearchParams();
      if (params.audience) q.append('audience', params.audience);
      if (params.all !== undefined) q.append('all', String(params.all));
      if (params.pageNumber !== undefined) q.append('pageNumber', String(params.pageNumber));
      if (params.pageSize !== undefined) q.append('pageSize', String(params.pageSize));
      url += `?${q.toString()}`;
    }
    const res = await fetchWithTimeout(url, {
      headers: getAuthHeaders(),
    });
    const data = await handleResponse<Announcement[] | PaginatedResponse<Announcement>>(res);
    if (Array.isArray(data)) return data;
    return data.items || data.data || [];
  },

  create: async (data: CreateAnnouncementRequest): Promise<Announcement> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/announcement`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const result = await handleResponse<Announcement>(res);
    recordActivity(`Dispatched bulletin: ${data.title}`, 'Communications', 'VERIFIED');
    return result;
  },

  delete: async (id: string): Promise<void> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/announcement/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
};

// Old school subscriptions, kept only so the super admin can cancel any still live on Paystack
export const paymentApi = {
  getLiveSubscriptions: async (): Promise<{ count: number; schools: { id: string; name: string }[] }> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/payment/subscriptions/live`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  retireSubscriptions: async (): Promise<{ cancelled: number; failed: { schoolId: string; name: string; error: string }[] }> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/payment/subscriptions/retire`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
};

export type IdCardHolderType = 'Admin' | 'Staff' | 'Student';

export interface IdCardHolder {
  type: IdCardHolderType;
  id: string;
  name: string;
  folder: string; // where the card goes in the ZIP, e.g. "Students/JSS 1 A"
  role?: string;
  number?: string;
  className?: string;
  paid: boolean; // paid for this session
}

export interface IdCardOrder {
  id: string;
  sessionName: string;
  type: 'Virtual' | 'Physical';
  status: 'Pending' | 'Paid' | 'Failed';
  printStatus: 'NotRequired' | 'ToPrint' | 'Delivered';
  adminCount: number;
  staffCount: number;
  studentCount: number;
  unitPrice: number;
  totalAmount: number;
  reference: string | null;
  createdAt: string;
  paidAt: string | null;
  schoolId?: string;
  schoolName?: string;
  seenAt?: string | null;
}

export interface IdCardSchoolSummary {
  school: { id: string; name: string };
  session: { id: string; name: string } | null;
  counts: { admins: number; staff: number; students: number };
  paid: { admins: number; staff: number; students: number };
  access: 'on' | 'off' | 'payments';
  orders: IdCardOrder[];
}

export interface IdCardPrices {
  virtualCardPrice: number;
  physicalCardPrice: number;
}

export type IdCardOrderType = IdCardOrder['type'];

// What a school admin sees on the pay page
export interface IdCardQuote {
  session: { id: string; name: string } | null;
  prices: { virtual: number; physical: number };
  counts: Record<'admins' | 'staff' | 'students', { total: number; paid: number }> | null;
  unpaidCount: number;
  totals: { virtual: number; physical: number };
  access: IdCardSchoolSummary['access'];
  orders: IdCardOrder[];
}

// ID cards: watermarked previews for everyone; prices, access and bulk downloads for the super admin
export const idCardApi = {
  myPreview: (): Promise<Blob> => fetchBlob(`${API_BASE_URL}/id-cards/me/preview`, 'Failed to load ID card preview'),
  studentPreview: (id: string): Promise<Blob> =>
    fetchBlob(`${API_BASE_URL}/student/${id}/idcard/preview`, 'Failed to load ID card preview'),
  staffPreview: (userId: string): Promise<Blob> =>
    fetchBlob(`${API_BASE_URL}/staff-attendance/staff/${userId}/idcard/preview`, 'Failed to load ID card preview'),
  teacherPreview: (id: string): Promise<Blob> =>
    fetchBlob(`${API_BASE_URL}/teacher/${id}/idcard/preview`, 'Failed to load ID card preview'),

  getPrices: async (): Promise<IdCardPrices> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/settings`, { headers: getAuthHeaders() });
    return handleResponse<IdCardPrices>(res);
  },
  updatePrices: async (data: Partial<IdCardPrices>): Promise<IdCardPrices> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/settings`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<IdCardPrices>(res);
  },
  getSchool: async (schoolId: string): Promise<IdCardSchoolSummary> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/schools/${schoolId}`, { headers: getAuthHeaders() });
    return handleResponse<IdCardSchoolSummary>(res);
  },
  // true: always allow downloads, false: always block, null: follow payments
  setAccess: async (schoolId: string, override: boolean | null) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/schools/${schoolId}/access`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ override }),
    });
    return handleResponse<{ access: IdCardSchoolSummary['access'] }>(res);
  },
  getHolders: async (schoolId: string): Promise<{ school: { id: string; name: string }; holders: IdCardHolder[] }> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/schools/${schoolId}/holders`, { headers: getAuthHeaders() });
    return handleResponse(res);
  },
  // Up to 8 cards per call; PDFs come back base64-encoded
  renderBatch: async (schoolId: string, holders: { type: IdCardHolderType; id: string }[]) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/schools/${schoolId}/batch`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ holders }),
    });
    return handleResponse<{ cards: { type: IdCardHolderType; id: string; fileName: string; pdf: string }[]; missing: { type: IdCardHolderType; id: string }[] }>(res);
  },

  // Paid orders from every school (super admin)
  getPaidOrders: async (): Promise<{ unseen: number; orders: IdCardOrder[] }> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/orders`, { headers: getAuthHeaders() });
    return handleResponse(res);
  },
  markOrdersSeen: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/orders/seen`, { method: 'POST', headers: getAuthHeaders() });
    return handleResponse<{ marked: number }>(res);
  },
  setPrintStatus: async (orderId: string, printStatus: 'ToPrint' | 'Delivered') => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/orders/${orderId}/print`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ printStatus }),
    });
    return handleResponse<{ printStatus: IdCardOrder['printStatus'] }>(res);
  },

  // School admin: paying for this session's cards
  getQuote: async (): Promise<IdCardQuote> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/school`, { headers: getAuthHeaders() });
    return handleResponse<IdCardQuote>(res);
  },
  createOrder: async (type: IdCardOrderType, groups: IdCardHolderType[]) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/school/orders`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ type, groups }),
    });
    return handleResponse<{ orderId: string; reference: string; authorizationUrl: string }>(res);
  },
  verifyOrder: async (reference: string): Promise<IdCardOrder> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/id-cards/school/orders/${encodeURIComponent(reference)}/verify`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    return handleResponse<IdCardOrder>(res);
  },
};

// Staff API (Bursar, Librarian, etc.)
// Attendance officers: support staff who can scan any student's ID card
export const attendanceOfficerApi = {
  getAll: async (): Promise<Staff[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/attendance-officer`, { headers: getAuthHeaders() });
    const data = await handleResponse<Staff[]>(res);
    return Array.isArray(data) ? data : [];
  },
  create: async (data: { fullName: string; email: string; phone?: string; password: string }): Promise<Staff> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/attendance-officer`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<Staff>(res);
  },
  delete: async (id: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/attendance-officer/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
};

export const staffApi = {
  getAll: async (): Promise<Staff[]> => {
    // The backend uses /bursar to list all bursars (which act as staff for now)
    const res = await fetchWithTimeout(`${API_BASE_URL}/bursar`, {
      headers: getAuthHeaders(),
    });
    const parsed = await res.clone().json().catch(() => null);
    return handleResponse<Staff[]>(res);
  },
  create: async (data: CreateStaffRequest): Promise<Staff> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/bursar`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<Staff>(res);
  },
  update: async (id: string, data: UpdateStaffRequest): Promise<Staff> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/staff/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<Staff>(res);
  },
  delete: async (id: string): Promise<void> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/staff/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  }
};

// Teacher Portal
export const teacherPortalApi = {
  getAssignments: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher-portal/assignments`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  getClasses: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher-portal/classes`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  getSubjects: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher-portal/subjects`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  getClassStudents: async (classId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher-portal/classes/${classId}/students`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  getProfile: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher-portal/profile`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  updateSignature: async (signatureUrl: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher-portal/signature`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ signatureUrl }),
    });
    return handleResponse(res);
  },
  updateStudentDomains: async (studentId: string, data: any) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/teacher-portal/form-class/students/${studentId}/domains`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
};

// Bursar Portal
export const bursarApi = {
  create: async (data: any) => {
    const body = JSON.stringify(data);
    const res = await fetchWithTimeout(`${API_BASE_URL}/bursar`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body,
    });
    if (!res.ok) {
      const errorText = await res.clone().text();
      console.error('[bursarApi.create] Error response:', errorText);
    }
    return handleResponse(res);
  },
  delete: async (id: string): Promise<void> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/bursar/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  getStudentFees: async (studentId: string, termId?: string) => {
    const qs = termId ? `?termId=${termId}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/bursar/fees/student/${studentId}${qs}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  // Every fee record for a term in one response
  getTermFees: async (termId: string): Promise<any[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/bursar/fees/term/${termId}`, {
      headers: getAuthHeaders(),
    });
    const data = await handleResponse<any[]>(res);
    return Array.isArray(data) ? data : [];
  },
  getClassFees: async (classId: string, termId?: string) => {
    const qs = termId ? `?termId=${termId}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/bursar/fees/class/${classId}${qs}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  recordFee: async (data: any) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/bursar/fees/record`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const result = await handleResponse(res);
    recordActivity(`Recorded student fee payment of ₦${data.amountPaid.toLocaleString()}`, 'Financials', 'VERIFIED');
    return result;
  },
  clearFee: async (studentId: string, termId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/bursar/fees/clear/${studentId}?termId=${termId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
    });
    const result = await handleResponse(res);
    recordActivity(`Cleared student term fees via Bursar`, 'Financials', 'VERIFIED');
    return result;
  },
  getReport: async (params?: any) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/bursar/fees/report${qs}`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
  getPendingCount: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/bursar/fees/pending-count`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
};

// Reports API
export const reportApi = {
  getEnrollment: async (termId?: string, academicSessionId?: string, classId?: string, gender?: string) => {
    const q = new URLSearchParams();
    if (termId) q.append('termId', termId);
    if (academicSessionId) q.append('academicSessionId', academicSessionId);
    if (classId) q.append('classId', classId);
    if (gender) q.append('gender', gender);
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/report/enrollment${qs}`, { headers: getAuthHeaders() });
    return handleResponse(res);
  },
  getAttendance: async (classId: string, termId: string, academicSessionId?: string) => {
    const q = new URLSearchParams();
    q.append('classId', classId);
    q.append('termId', termId);
    if (academicSessionId) q.append('academicSessionId', academicSessionId);
    const res = await fetchWithTimeout(`${API_BASE_URL}/report/attendance?${q.toString()}`, { headers: getAuthHeaders() });
    return handleResponse(res);
  },
  getPerformance: async (classId?: string, termId?: string, academicSessionId?: string) => {
    const q = new URLSearchParams();
    if (classId) q.append('classId', classId);
    if (termId) q.append('termId', termId);
    if (academicSessionId) q.append('academicSessionId', academicSessionId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/report/performance${qs}`, { headers: getAuthHeaders() });
    return handleResponse(res);
  },
  getFeePayment: async (termId?: string, academicSessionId?: string) => {
    const q = new URLSearchParams();
    if (termId) q.append('termId', termId);
    if (academicSessionId) q.append('academicSessionId', academicSessionId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/report/feepayment${qs}`, { headers: getAuthHeaders() });
    return handleResponse(res);
  },
  getRevenue: async (startDate?: string, endDate?: string) => {
    const q = new URLSearchParams();
    if (startDate) q.append('startDate', startDate);
    if (endDate) q.append('endDate', endDate);
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/report/revenue${qs}`, { headers: getAuthHeaders() });
    return handleResponse(res);
  },
  getStudentStatus: async (termId?: string, status?: string, academicSessionId?: string) => {
    const q = new URLSearchParams();
    if (termId) q.append('termId', termId);
    if (status) q.append('status', status);
    if (academicSessionId) q.append('academicSessionId', academicSessionId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/report/studentstatus${qs}`, { headers: getAuthHeaders() });
    return handleResponse(res);
  },
  getStaff: async () => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/report/staff`, { headers: getAuthHeaders() });
    return handleResponse(res);
  },
  getOutstandingFees: async (termId?: string, academicSessionId?: string) => {
    const q = new URLSearchParams();
    if (termId) q.append('termId', termId);
    if (academicSessionId) q.append('academicSessionId', academicSessionId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/report/outstandingfees${qs}`, { headers: getAuthHeaders() });
    return handleResponse(res);
  },
};

// Promotion API
export const promotionApi = {
  promote: async (data: { mappings: { sourceClassId: string, targetClassId: string }[] }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/promotion/promote`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  graduate: async (data: { classId: string }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/promotion/graduate`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  markLeft: async (studentId: string, reason?: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/promotion/mark-left/${studentId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ reason }),
    });
    return handleResponse(res);
  },
  getStudentHistory: async (studentId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/promotion/student/${studentId}/history`, {
      headers: getAuthHeaders(),
    });
    return handleResponse(res);
  },
};

// Scheme of Work
export const schemeOfWorkApi = {
  create: async (data: { classId: string, subjectId: string, termId: string, topics: any[] }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/scheme-of-work`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const result = await handleResponse(res);
    recordActivity(`Uploaded Scheme of Work for Subject`, 'Academics', 'VERIFIED');
    return result;
  },
  
  update: async (id: string, data: { topics: any[] }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/scheme-of-work/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    const result = await handleResponse(res);
    recordActivity(`Updated Scheme of Work`, 'Academics', 'VERIFIED');
    return result;
  },
  
  delete: async (id: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/scheme-of-work/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    const result = await handleResponse(res);
    recordActivity(`Deleted Scheme of Work`, 'Academics', 'VERIFIED');
    return result;
  },

  review: async (id: string, data: { status: "Approved" | "Rejected", rejectionReason?: string }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/scheme-of-work/${id}/review`, {
      method: 'PATCH',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  updateProgress: async (id: string, data: { week: number, isCompleted: boolean }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/scheme-of-work/${id}/progress`, {
      method: 'PATCH',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
  
  getBySubject: async (classId: string, subjectId: string, termId: string) => {
    const url = `${API_BASE_URL}/scheme-of-work/class/${classId}/subject/${subjectId}/term/${termId}`;
    const res = await fetchWithTimeout(url, {
      headers: getAuthHeaders(),
    });
    const data = await handleResponse(res);
    return data;
  },
  
  getByClass: async (classId: string, termId: string) => {
    const url = `${API_BASE_URL}/scheme-of-work/class/${classId}/term/${termId}`;
    const res = await fetchWithTimeout(url, {
      headers: getAuthHeaders(),
    });
    const data = await handleResponse(res);
    return data;
  }
};

// Public API
export const publicApi = {
  submitContact: async (data: { name: string; email: string; phone?: string; schoolName: string; message?: string; website?: string | null }) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },
};

// ─── Website visitors ──────────────────────────────────────────────────

export type VisitorRange = 'today' | '7d' | '30d' | '90d';

export interface VisitorRow {
  key: string | null;
  views: number;
  visitors: number;
}

export interface VisitorStats {
  range: VisitorRange;
  /** Each series bucket is one hour (today) or one day, as "YYYY-MM-DDTHH" in Nigerian time */
  unit: 'hour' | 'day';
  totals: { views: number; visitors: number };
  previous: { views: number; visitors: number };
  /** Visitors seen in the last 5 minutes */
  liveVisitors: number;
  series: { bucket: string; views: number; visitors: number }[];
  pages: VisitorRow[];
  sources: VisitorRow[];
  countries: VisitorRow[];
  devices: VisitorRow[];
  browsers: VisitorRow[];
  os: VisitorRow[];
}

export const analyticsApi = {
  /** Counts a public page view. Fire-and-forget: never throws, never blocks the page. */
  trackPageView: (data: { path: string; referrer?: string; utmSource?: string }) => {
    fetch(`${API_BASE_URL}/analytics/pageview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {});
  },

  getVisitorStats: async (range: VisitorRange): Promise<VisitorStats> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/analytics/visitors?range=${range}`, {
      headers: getAuthHeaders(),
      cache: 'no-store',
    });
    const body = await handleResponse<any>(res);
    return (body?.data ?? body) as VisitorStats;
  },
};

// ─── Messages ──────────────────────────────────────────────────────────

export type MessagingRole = 'SchoolAdmin' | 'Teacher' | 'Bursar' | 'AttendanceOfficer' | 'Student';

/** How the other person is connected to the signed-in user; the page turns it into words. */
export interface RelationshipTag {
  role: MessagingRole;
  subjects?: string[];
  formTeacher?: boolean;
  formClasses?: string[];
  className?: string | null;
  yourFormClass?: boolean;
}

export interface MessagePerson {
  id: string;
  name: string;
  avatarUrl: string;
  tag: RelationshipTag | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  other: MessagePerson;
  lastMessage: ChatMessage | null;
  lastMessageAt: string;
  unread: number;
}

export type MessageBlockedReason = 'not_allowed' | 'replies_off' | 'link_ended' | 'inactive';

export interface ConversationDetail {
  id: string;
  other: MessagePerson;
  canReply: boolean;
  blockedReason: MessageBlockedReason | null;
  messages: ChatMessage[];
  hasMore: boolean;
}

export interface MessageContact extends MessagePerson {
  conversationId: string | null;
}

export interface MessagingSettings {
  studentRepliesToAdmin: boolean;
  parentEmails: boolean;
}

/** Fired after a conversation is read, so the sidebar badge updates at once. */
export const MESSAGES_READ_EVENT = 'leoned_messages_read';

export const messagingApi = {
  getConversations: async (): Promise<ConversationSummary[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/messages/conversations`, { headers: getAuthHeaders() });
    return handleResponse<ConversationSummary[]>(res);
  },
  getUnreadCount: async (): Promise<number> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/messages/unread-count`, { headers: getAuthHeaders() });
    return (await handleResponse<{ count: number }>(res)).count;
  },
  getContacts: async (q = ''): Promise<MessageContact[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/messages/contacts?q=${encodeURIComponent(q)}`, { headers: getAuthHeaders() });
    return handleResponse<MessageContact[]>(res);
  },
  getConversation: async (id: string, before?: string): Promise<ConversationDetail> => {
    const qs = before ? `?before=${encodeURIComponent(before)}` : '';
    const res = await fetchWithTimeout(`${API_BASE_URL}/messages/conversations/${id}${qs}`, { headers: getAuthHeaders() });
    return handleResponse<ConversationDetail>(res);
  },
  startConversation: async (recipientId: string, body: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/messages/conversations`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ recipientId, body }),
    });
    return handleResponse<{ conversationId: string; message: ChatMessage }>(res);
  },
  send: async (conversationId: string, body: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/messages/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ body }),
    });
    return handleResponse<{ conversationId: string; message: ChatMessage }>(res);
  },
  markRead: async (conversationId: string) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/messages/conversations/${conversationId}/read`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    return handleResponse<{ read: boolean }>(res);
  },
  getSettings: async (): Promise<MessagingSettings> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/messages/settings`, { headers: getAuthHeaders() });
    return handleResponse<MessagingSettings>(res);
  },
  updateSettings: async (data: Partial<MessagingSettings>): Promise<MessagingSettings> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/messages/settings`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse<MessagingSettings>(res);
  },
};

// ─── What's new ────────────────────────────────────────────────────────

/** Banners introducing new features; each shows until the person skips or tries it. */
export type WhatsNewKey = 'messaging';

export const whatsNewApi = {
  getPending: async (): Promise<WhatsNewKey[]> => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/whats-new`, { headers: getAuthHeaders() });
    return (await handleResponse<{ pending: WhatsNewKey[] }>(res)).pending;
  },
  dismiss: async (key: WhatsNewKey) => {
    const res = await fetchWithTimeout(`${API_BASE_URL}/whats-new/${key}/dismiss`, { method: 'POST', headers: getAuthHeaders() });
    return handleResponse<{ dismissed: WhatsNewKey }>(res);
  },
};

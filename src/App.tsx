import { signOut } from 'firebase/auth'
import { Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell'
import { Notice } from './components/Notice'
import { TeacherShell } from './components/TeacherShell'
import { card } from './components/ui'
import { firebase, type FirebaseServices } from './lib/firebase'
import { MAX_RETRIES } from './lib/retry'
import {
  CLASSES_PATH,
  COMPOSE_PATH,
  EXAMS_PATH,
  REPORTS_PATH,
  RESULTS_PATH,
  SETTINGS_PATH,
  TEACHER_HOME,
  teacherPages,
} from './lib/teacherPages'
import { useAuthState } from './lib/useAuthState'
import { ClassesPage } from './pages/classes/ClassesPage'
import { ComposePage } from './pages/compose/ComposePage'
import { ExamsPage } from './pages/exams/ExamsPage'
import { LoginPage } from './pages/LoginPage'
import { OverviewPage } from './pages/overview/OverviewPage'
import { MonthlyReportPage } from './pages/reports/MonthlyReportPage'
import { ResultsPage } from './pages/results/ResultsPage'
import { SettingsPage } from './pages/settings/SettingsPage'
import { LessonRunner } from './pages/student/LessonRunner'
import { StudentHome, StudentResults, StudentSchedule } from './pages/StudentHome'

/** Các mục đã có trang riêng; mục còn lại hiện "làm sau" */
const builtPages: string[] = [TEACHER_HOME, CLASSES_PATH, COMPOSE_PATH, EXAMS_PATH, RESULTS_PATH, REPORTS_PATH, SETTINGS_PATH]

export function App() {
  if (!firebase) {
    return (
      <Notice title="Chưa nối với Firebase">
        Chép file .env.example thành .env, điền đủ 5 giá trị rồi chạy lại app.
      </Notice>
    )
  }
  return <SignedApp services={firebase} />
}

function SignedApp({ services }: { services: FirebaseServices }) {
  const { state, reload } = useAuthState(services)
  const logout = () => void signOut(services.auth)

  switch (state.status) {
    case 'loading':
      return (
        <Notice
          title={
            state.retry ? `Mạng yếu, đang thử lại ${state.retry}/${MAX_RETRIES}…` : 'Đang tải…'
          }
        />
      )
    case 'signed-out':
      return (
        <LoginPage
          auth={services.auth}
          lostNetwork={state.reason === 'network'}
          onReload={reload}
        />
      )
    case 'no-profile':
      return (
        <Notice title="Tài khoản chưa được cấp quyền" onLogout={logout}>
          Hãy báo giáo viên kiểm tra lại tài khoản của bạn.
        </Notice>
      )
    case 'error':
      return (
        <Notice title="Không đọc được hồ sơ" onLogout={logout}>
          Tải lại trang. Nếu vẫn lỗi, hãy báo giáo viên.
        </Notice>
      )
    case 'signed-in':
      return state.profile.role === 'teacher' ? (
        <TeacherShell name={state.profile.name} onLogout={logout}>
          <Routes>
            <Route path={`${CLASSES_PATH}/*`} element={<ClassesPage services={services} />} />
            <Route path={SETTINGS_PATH} element={<SettingsPage services={services} />} />
            <Route path={COMPOSE_PATH} element={<ComposePage services={services} />} />
            <Route path={`${EXAMS_PATH}/*`} element={<ExamsPage services={services} />} />
            <Route path={RESULTS_PATH} element={<ResultsPage services={services} />} />
            <Route path={TEACHER_HOME} element={<OverviewPage services={services} name={state.profile.name} />} />
            <Route path={REPORTS_PATH} element={<MonthlyReportPage services={services} />} />
            {teacherPages.filter(({ path }) => !builtPages.includes(path)).map(({ path, label }) => (
              <Route
                key={path}
                path={path}
                element={
                  <>
                    <h1 className="text-2xl font-bold">{label}</h1>
                    <p className={`mt-4 text-stone-600 ${card}`}>Phần này sẽ làm sau.</p>
                  </>
                }
              />
            ))}
            <Route path="*" element={<Navigate to={TEACHER_HOME} replace />} />
          </Routes>
        </TeacherShell>
      ) : (
        <AppShell name={state.profile.name} onLogout={logout}>
          <Routes>
            <Route
              path="/hs"
              element={
                <StudentHome
                  services={services}
                  uid={state.uid}
                  classId={state.profile.classId ?? ''}
                  name={state.profile.name}
                />
              }
            />
            <Route
              path="/hs/lich-hoc"
              element={<StudentSchedule services={services} uid={state.uid} classId={state.profile.classId ?? ''} />}
            />
            <Route
              path="/hs/ket-qua"
              element={<StudentResults services={services} uid={state.uid} classId={state.profile.classId ?? ''} />}
            />
            <Route path="/hs/bai/:assignmentId" element={<LessonRunner services={services} uid={state.uid} />} />
            <Route path="*" element={<Navigate to="/hs" replace />} />
          </Routes>
        </AppShell>
      )
  }
}

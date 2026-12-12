import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, HOME } from './lib/auth';
import { PageLoader } from './components/ui';
import Layout from './components/Layout';

import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import Scan from './pages/Scan';

const Settings = lazy(() => import('./pages/Settings'));

const PatientDashboard = lazy(() => import('./pages/patient/Dashboard'));
const PatientCard = lazy(() => import('./pages/patient/Card'));
const PatientRecords = lazy(() => import('./pages/patient/Records'));
const PatientConsents = lazy(() => import('./pages/patient/Consents'));
const PatientAppointments = lazy(() => import('./pages/patient/Appointments'));
const PatientAccessLog = lazy(() => import('./pages/patient/AccessLog'));
const PatientAssistant = lazy(() => import('./pages/patient/Assistant'));
const PatientCare = lazy(() => import('./pages/patient/Care'));
const PatientProfile = lazy(() => import('./pages/patient/Profile'));

const DoctorDashboard = lazy(() => import('./pages/doctor/Dashboard'));
const DoctorPatients = lazy(() => import('./pages/doctor/Patients'));
const DoctorScan = lazy(() => import('./pages/doctor/Scan'));
const DoctorPatientView = lazy(() => import('./pages/doctor/PatientView'));
const DoctorAppointments = lazy(() => import('./pages/doctor/Appointments'));
const DoctorConsents = lazy(() => import('./pages/doctor/Consents'));

const HospitalDashboard = lazy(() => import('./pages/hospital/Dashboard'));
const HospitalDoctors = lazy(() => import('./pages/hospital/Doctors'));
const HospitalPatients = lazy(() => import('./pages/hospital/Patients'));
const HospitalAppointments = lazy(() => import('./pages/hospital/Appointments'));
const AuditLog = lazy(() => import('./pages/shared/AuditLog'));

const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminHospitals = lazy(() => import('./pages/admin/Hospitals'));
const AdminUsers = lazy(() => import('./pages/admin/Users'));

function Guard({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={HOME[user.role]} replace />;
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

export default function App() {
  const { user, loading } = useAuth();
  const authed = (el) => (loading ? <PageLoader /> : user ? <Navigate to={HOME[user.role]} replace /> : el);

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={authed(<Login />)} />
      <Route path="/register" element={authed(<Register />)} />
      <Route path="/scan/:token" element={<Scan />} />

      <Route element={<Guard><Layout /></Guard>}>
        <Route path="/settings" element={<Settings />} />

        <Route path="/patient" element={<Guard roles={['patient']}><PatientDashboard /></Guard>} />
        <Route path="/patient/card" element={<Guard roles={['patient']}><PatientCard /></Guard>} />
        <Route path="/patient/records" element={<Guard roles={['patient']}><PatientRecords /></Guard>} />
        <Route path="/patient/consents" element={<Guard roles={['patient']}><PatientConsents /></Guard>} />
        <Route path="/patient/appointments" element={<Guard roles={['patient']}><PatientAppointments /></Guard>} />
        <Route path="/patient/access-log" element={<Guard roles={['patient']}><PatientAccessLog /></Guard>} />
        <Route path="/patient/assistant" element={<Guard roles={['patient']}><PatientAssistant /></Guard>} />
        <Route path="/patient/care" element={<Guard roles={['patient']}><PatientCare /></Guard>} />
        <Route path="/patient/profile" element={<Guard roles={['patient']}><PatientProfile /></Guard>} />

        <Route path="/doctor" element={<Guard roles={['doctor']}><DoctorDashboard /></Guard>} />
        <Route path="/doctor/patients" element={<Guard roles={['doctor']}><DoctorPatients /></Guard>} />
        <Route path="/doctor/patients/:id" element={<Guard roles={['doctor']}><DoctorPatientView /></Guard>} />
        <Route path="/doctor/scan" element={<Guard roles={['doctor']}><DoctorScan /></Guard>} />
        <Route path="/doctor/appointments" element={<Guard roles={['doctor']}><DoctorAppointments /></Guard>} />
        <Route path="/doctor/consents" element={<Guard roles={['doctor']}><DoctorConsents /></Guard>} />

        <Route path="/hospital" element={<Guard roles={['hospital_admin']}><HospitalDashboard /></Guard>} />
        <Route path="/hospital/doctors" element={<Guard roles={['hospital_admin']}><HospitalDoctors /></Guard>} />
        <Route path="/hospital/patients" element={<Guard roles={['hospital_admin']}><HospitalPatients /></Guard>} />
        <Route path="/hospital/appointments" element={<Guard roles={['hospital_admin']}><HospitalAppointments /></Guard>} />
        <Route path="/hospital/audit" element={<Guard roles={['hospital_admin']}><AuditLog scope="hospital" /></Guard>} />

        <Route path="/admin" element={<Guard roles={['super_admin']}><AdminDashboard /></Guard>} />
        <Route path="/admin/hospitals" element={<Guard roles={['super_admin']}><AdminHospitals /></Guard>} />
        <Route path="/admin/users" element={<Guard roles={['super_admin']}><AdminUsers /></Guard>} />
        <Route path="/admin/audit" element={<Guard roles={['super_admin']}><AuditLog scope="admin" /></Guard>} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

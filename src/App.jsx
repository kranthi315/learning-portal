import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownToLine, ArrowLeft, ArrowRight, Award, BarChart3, Bell, BookOpen, BriefcaseBusiness,
  CalendarDays, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3,
  Cloud, Download, Eye, EyeOff, FileCheck2, FileText, Filter, Globe2, GraduationCap, LayoutDashboard,
  LifeBuoy, LockKeyhole, LogOut, Mail, Menu, MessageSquareText, MoreHorizontal, Play, Plus, Search,
  Settings, ShieldCheck, SlidersHorizontal, Sparkles, Upload, UserCog, UserRound, Users, X, Zap,
} from 'lucide-react';
import {
  assignments as initialAssignments, colleaguesById, courses, demoUsers, guestPreviewProfiles,
  lessons, notifications, quizQuestions,
} from './data.js';
import { getAuthConfigurationError, getPasswordResetUrl, initializeAuth, signInWithMicrosoft, signOutFromMicrosoft } from './services/auth.js';
import { createCertificatePdf } from './services/certificatePdf.js';
import { useDemoState } from './services/demoState.js';
import {
  getCurrentUser, getDemoAuthConfiguration, getManagedUsers, restoreDemoSession,
  registerDemoAccount, setDemoSessionActive, signInWithDemo, signOutFromDemo,
  updateCurrentUserProfile, updateManagedUser,
} from './services/learningApi.js';

const demoLoginEnabledByBuild = import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';
const hasAuthRedirectResponse = /(?:^|[#&?])(?:code|error)=/i.test(`${window.location.search}${window.location.hash}`);
const learningLinks = [['Dashboard', LayoutDashboard], ['My learning', GraduationCap], ['Course catalog', BookOpen]];
const activityLinks = [['Assignments', FileCheck2], ['Assessments', CircleHelp], ['Certifications', Award], ['Notifications', Bell]];
const roleLinks = [
  ['Instructor dashboard', BriefcaseBusiness],
  ['Admin dashboard', BarChart3],
  ['User management', Users],
  ['Reports & analytics', Activity],
];
const pageMap = {
  Dashboard: 'dashboard', 'Course catalog': 'catalog', 'My learning': 'learning',
  Assignments: 'assignments', Assessments: 'assessments', Certifications: 'certifications',
  Notifications: 'notifications', 'Instructor dashboard': 'instructor', 'Admin dashboard': 'admin',
  'User management': 'users', 'Reports & analytics': 'reports', 'My Profile': 'profile',
  'Account Settings': 'account-settings', 'Notification Preferences': 'notification-settings',
  'Help and Support': 'help', 'About Learning Hub': 'about',
};
const preferenceDefaults = {
  emailDeadlines: true,
  emailGrades: true,
  emailCourseUpdates: false,
  productUpdates: false,
  language: 'English (United States)',
  compactMode: false,
};
const fmt = (n) => String(n).padStart(2, '0');

function App() {
  const [authReady, setAuthReady] = useState(!hasAuthRedirectResponse);
  const [authFlowRequested, setAuthFlowRequested] = useState(hasAuthRedirectResponse);
  const [authError, setAuthError] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [account, setAccount] = useState(hasAuthRedirectResponse ? null : guestPreviewProfiles.Student);
  const [signedIn, setSignedIn] = useState(!hasAuthRedirectResponse);
  const [isDemoSession, setIsDemoSession] = useState(false);
  const [isGuestDemo, setIsGuestDemo] = useState(!hasAuthRedirectResponse);
  const [demoAuthEnabled, setDemoAuthEnabled] = useState(false);
  const [demoAuthStatus, setDemoAuthStatus] = useState('checking');
  const [page, setPage] = useState('dashboard');
  const [role, setRole] = useState(hasAuthRedirectResponse ? null : 'Student');
  const [preferenceStore, setPreferenceStore] = useDemoState('preferences', {});
  const [courseId, setCourseId] = useState('az900');
  const [enrolledCourseIds, setEnrolledCourseIds] = useDemoState('enrolled-courses', courses.filter((course) => course.enrolled).map((course) => course.id));
  const [lessonIndex, setLessonIndex] = useState(0);
  const [doneLessonsByCourse, setDoneLessonsByCourse] = useDemoState('completed-lessons', { az900: [0, 1, 2, 3] });
  const [courseSearch, setCourseSearch] = useState('');
  const [category, setCategory] = useState('All categories');
  const [level, setLevel] = useState('All levels');
  const [statusFilter, setStatusFilter] = useState('All courses');
  const [storedAssignmentsList, setAssignmentsList] = useDemoState('assignments', initialAssignments);
  const [selectedAssignment, setSelectedAssignment] = useState(1);
  const [selectedFile, setSelectedFile] = useState(null);
  const [comment, setComment] = useState('');
  const [quizAnswers, setQuizAnswers] = useDemoState('assessment-draft', {});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [assessmentHistory, setAssessmentHistory] = useDemoState('assessment-history', []);
  const [readNotifications, setReadNotifications] = useDemoState('read-notifications', []);
  const [notificationFilter, setNotificationFilter] = useState('All');
  const [globalSearch, setGlobalSearch] = useState('');
  const [toast, setToast] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [filterDate, setFilterDate] = useState('Last 30 days');

  const identityKey = account?.userId || 'unavailable';
  const profile = {
    displayName: account?.profile?.displayName || account?.displayName || account?.email?.split('@')[0] || 'Learner',
    phone: account?.profile?.phone || '',
    department: account?.profile?.department || '',
    designation: account?.profile?.designation || '',
    employeeId: account?.profile?.employeeId || '',
    manager: account?.profile?.manager || '',
  };
  const preferences = { ...preferenceDefaults, ...(preferenceStore[identityKey] || {}) };
  const updatePreference = (key, value) => setPreferenceStore((current) => ({
    ...current,
    [identityKey]: { ...preferenceDefaults, ...(current[identityKey] || {}), [key]: value },
  }));
  const navGroups = [
    { label: 'LEARN', links: learningLinks },
    { label: 'MY ACTIVITY', links: activityLinks },
    { label: 'MANAGE', links: roleLinks },
  ];

  useEffect(() => {
    if (!authFlowRequested) return undefined;
    let active = true;
    const restoreMicrosoftSession = async () => {
      if (getAuthConfigurationError()) return false;
      try {
        const identity = await initializeAuth();
        if (!identity) return false;
        const applicationUser = await getCurrentUser();
        if (active) {
          setAccount(applicationUser);
          setRole(applicationUser.role);
          setSignedIn(true);
          setIsDemoSession(false);
          setIsGuestDemo(false);
          setAuthFlowRequested(false);
          setAuthReady(true);
          setDemoSessionActive(false);
        }
        return true;
      } catch (error) {
        console.error('Unable to restore the Learning Hub sign-in session.', error);
        if (active) {
          setAuthError(authErrorMessage(error));
        }
        return false;
      }
    };
    const checkDemoAuthConfiguration = async () => {
      try {
        const configuration = await getDemoAuthConfiguration();
        if (active) {
          setDemoAuthEnabled(configuration.enabled);
          setDemoAuthStatus(configuration.enabled ? 'enabled' : 'disabled');
        }
        return configuration.enabled;
      } catch (error) {
        console.error('Unable to check the demo sign-in service.', error);
        if (active) {
          setDemoAuthEnabled(false);
          setDemoAuthStatus('unavailable');
          setAuthError(authErrorMessage(error));
        }
        return false;
      }
    };
    const restoreDemoSessionIfPresent = async () => {
      if (!await checkDemoAuthConfiguration()) return false;
      try {
        const demoUser = await restoreDemoSession();
        if (!demoUser || !active) return false;
        setAccount(demoUser);
        setRole(demoUser.role);
        setSignedIn(true);
        setIsDemoSession(true);
        setIsGuestDemo(false);
        setAuthFlowRequested(false);
        setAuthReady(true);
        setAuthError('');
        return true;
      } catch (error) {
        console.error('Unable to restore the demo sign-in session.', error);
        if (active) {
          setAuthError(authErrorMessage(error));
        }
        return false;
      }
    };
    const restoreSession = async () => {
      if (hasAuthRedirectResponse) {
        await checkDemoAuthConfiguration();
        await restoreMicrosoftSession();
        return;
      }
      if (await restoreDemoSessionIfPresent()) return;
      await restoreMicrosoftSession();
    };
    restoreSession().catch((error) => {
      console.error('Unable to restore a Learning Hub session.', error);
      if (active) setAuthError(authErrorMessage(error));
    }).finally(() => {
      if (active) setAuthReady(true);
    });
    return () => { active = false; };
  }, [authFlowRequested]);
  useEffect(() => {
    if (!signedIn) return undefined;
    const handleSessionExpired = (event) => {
      setAccount(null);
      setIsDemoSession(false);
      setDemoSessionActive(false);
      setIsGuestDemo(true);
      setAccount(guestPreviewProfiles.Student);
      setRole('Student');
      setSignedIn(true);
      setAuthFlowRequested(false);
      setPage('dashboard');
      setAuthError(event.detail?.message || 'Your sign-in session has expired. Sign in again to continue.');
    };
    const handleShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        document.querySelector('.global-search input')?.focus();
      }
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
        setSidebarOpen(false);
      }
    };
    window.addEventListener('learninghub:session-expired', handleSessionExpired);
    window.addEventListener('keydown', handleShortcut);
    return () => {
      window.removeEventListener('learninghub:session-expired', handleSessionExpired);
      window.removeEventListener('keydown', handleShortcut);
    };
  }, [signedIn]);

  const assignmentsList = useMemo(() => storedAssignmentsList.map((assignment) => {
    const defaults = initialAssignments.find((item) => item.id === assignment.id);
    return defaults ? { ...defaults, ...assignment } : assignment;
  }), [storedAssignmentsList]);
  const allCourses = useMemo(() => courses.map((course) => ({ ...course, enrolled: enrolledCourseIds.includes(course.id) })), [enrolledCourseIds]);
  const activeCourse = allCourses.find((course) => course.id === courseId) || allCourses[0];
  const doneLessons = doneLessonsByCourse[courseId] || [];
  const assignment = assignmentsList.find((item) => item.id === selectedAssignment) || assignmentsList[0];
  const filteredCourses = useMemo(() => allCourses.filter((course) => {
    const matchesText = `${course.title} ${course.code} ${course.description}`.toLowerCase().includes(courseSearch.toLowerCase());
    const matchesCategory = category === 'All categories' || course.category === category;
    const matchesLevel = level === 'All levels' || course.difficulty === level;
    const matchesStatus = statusFilter === 'All courses' || (statusFilter === 'Enrolled' ? course.enrolled : !course.enrolled);
    return matchesText && matchesCategory && matchesLevel && matchesStatus;
  }), [allCourses, courseSearch, category, level, statusFilter]);
  const completedLessons = doneLessons.filter((index) => index < lessons.length).length;
  const progress = Math.round((completedLessons / lessons.length) * 100);
  const unreadCount = notifications.filter((item) => item.unread && !readNotifications.includes(item.title)).length;
  const alert = (text) => { setToast(text); window.setTimeout(() => setToast(''), 3000); };
  const allowedPage = (nextPage) => {
    if (isGuestDemo) return true;
    if (['admin', 'users', 'reports'].includes(nextPage)) return role === 'Administrator';
    if (nextPage === 'instructor') return role === 'Instructor';
    return true;
  };
  const navigate = (nextPage) => {
    setPage(allowedPage(nextPage) ? nextPage : 'access-denied');
    setSidebarOpen(false);
    setProfileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const handleMicrosoftSignIn = async (email) => {
    setAuthError('');
    setIsSigningIn(true);
    setDemoSessionActive(false);
    setIsDemoSession(false);
    try {
      await signInWithMicrosoft(email);
    } catch (error) {
      console.error('Microsoft Entra sign-in failed.', error);
      setAuthError(authErrorMessage(error));
      setIsSigningIn(false);
    }
  };
  const openSignInOptions = () => {
    setProfileMenuOpen(false);
    setAuthError('');
    setIsGuestDemo(false);
    setAccount(null);
    setRole(null);
    setSignedIn(false);
    setAuthReady(false);
    setAuthFlowRequested(true);
  };
  const continueAsGuest = (destination = 'dashboard') => {
    setAuthFlowRequested(false);
    setAuthReady(true);
    setAccount(guestPreviewProfiles.Student);
    setRole('Student');
    setPage(destination);
    setSignedIn(true);
    setIsDemoSession(false);
    setIsGuestDemo(true);
    setDemoSessionActive(false);
    setAuthError('');
  };
  const changeGuestPreview = (nextRole) => {
    setRole(nextRole);
    setAccount(guestPreviewProfiles[nextRole]);
    setPage(nextRole === 'Instructor' ? 'instructor' : nextRole === 'Administrator' ? 'admin' : 'dashboard');
    setProfileMenuOpen(false);
  };
  const handleDemoSignIn = async (email, password, selectedRole) => {
    setAuthError('');
    setIsSigningIn(true);
    try {
      const demoUser = await signInWithDemo(email, password, selectedRole);
      setAccount(demoUser);
      setRole(demoUser.role);
      setIsGuestDemo(false);
      setAuthFlowRequested(false);
      setAuthReady(true);
      setPage('dashboard');
      setSignedIn(true);
      setIsDemoSession(true);
    } catch (error) {
      console.error('Demo sign-in failed.', error);
      setAuthError(authErrorMessage(error));
    } finally {
      setIsSigningIn(false);
    }
  };
  const handleDemoRegistration = async (displayName, email, password) => {
    setAuthError('');
    setIsSigningIn(true);
    try {
      await registerDemoAccount(displayName, email, password);
      setAuthError('');
      return true;
    } catch (error) {
      console.error('Demo account registration failed.', error);
      setAuthError(authErrorMessage(error));
      return false;
    } finally {
      setIsSigningIn(false);
    }
  };
  const handleSignOut = async () => {
    setLogoutConfirm(false);
    if (isGuestDemo) {
      openSignInOptions();
      return;
    }
    if (isDemoSession) {
      try {
        await signOutFromDemo();
        setAccount(null);
        setRole(null);
        setSignedIn(false);
        setIsDemoSession(false);
        setIsGuestDemo(false);
        setAuthReady(false);
        setAuthFlowRequested(true);
        setAuthError('');
      } catch (error) {
        console.error('Demo sign-out failed.', error);
        alert(authErrorMessage(error));
      }
      return;
    }
    try {
      await signOutFromMicrosoft();
    } catch (error) {
      console.error('Microsoft Entra sign-out failed.', error);
      setAuthError(authErrorMessage(error));
      alert('Sign-out could not be completed. Please try again.');
    }
  };
  const saveProfile = async (updatedProfile) => {
    if (isGuestDemo) {
      setAccount((current) => ({ ...current, profile: { ...current.profile, ...updatedProfile } }));
      alert('Profile changes are simulated in this guest preview.');
      return;
    }
    try {
      const savedProfile = await updateCurrentUserProfile(updatedProfile);
      setAccount((current) => ({ ...current, profile: { ...current.profile, ...savedProfile.profile } }));
      alert('Profile updated.');
    } catch (error) {
      console.error('Unable to update the user profile.', error);
      alert(authErrorMessage(error));
    }
  };
  const openCourse = (id) => { setCourseId(id); setLessonIndex(0); navigate('course'); };
  const enrollCourse = (id) => {
    setEnrolledCourseIds((current) => current.includes(id) ? current : [...current, id]);
    const title = courses.find((course) => course.id === id)?.title || 'course';
    alert(isGuestDemo ? `${title} added to this browser's sample learning plan.` : `Enrolled in ${title}`);
  };
  const markLesson = () => {
    setDoneLessonsByCourse((current) => {
      const currentCourseLessons = current[courseId] || [];
      return currentCourseLessons.includes(lessonIndex) ? current : { ...current, [courseId]: [...currentCourseLessons, lessonIndex] };
    });
    alert(isGuestDemo ? 'Lesson progress saved in this browser preview.' : 'Lesson marked as complete');
  };
  const downloadCertificate = (courseTitle = 'Azure AI Fundamentals') => {
    const blob = createCertificatePdf(courseTitle);
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = 'sample-certificate.pdf';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const submitAssignment = (event) => {
    event.preventDefault();
    if (!selectedFile) return alert('Choose a file before submitting.');
    if (selectedFile.size > 25 * 1024 * 1024) return alert('Files must be 25 MB or smaller.');
    setAssignmentsList((current) => current.map((item) => item.id === assignment.id ? { ...item, status: 'Submitted', submissionComment: comment, submittedFileName: selectedFile.name } : item));
    alert(isGuestDemo
      ? `${assignment.title} submission simulated. No file was uploaded to a service.`
      : `${assignment.title} submitted successfully`);
    navigate('assignments');
    setSelectedFile(null);
  };
  const submitQuiz = () => {
    if (quizSubmitted) return;
    const result = {
      id: `${Date.now()}`,
      score: Math.round(score / quizQuestions.length * 100),
      completedAt: new Date().toISOString(),
    };
    setAssessmentHistory((current) => [result, ...current]);
    setQuizSubmitted(true);
    if (isGuestDemo) alert('Assessment result simulated and saved in this browser preview.');
    navigate('results');
  };
  const saveQuiz = () => { alert(isGuestDemo ? 'Assessment draft saved in this browser preview.' : 'Your progress has been saved. You can continue later.'); navigate('assessments'); };
  const score = quizQuestions.reduce((total, question, index) => {
    const selected = quizAnswers[index];
    if (question.type === 'multi') return total + (JSON.stringify([...(selected || [])].sort()) === JSON.stringify([...question.answer].sort()) ? 1 : 0);
    return total + (selected === question.answer ? 1 : 0);
  }, 0);

  if (!authReady) return <div className="auth-loading" role="status"><span className="login-spinner" /> Connecting to your sign-in provider…</div>;
  if (!signedIn) return <Login
    email={loginEmail}
    setEmail={setLoginEmail}
    error={authError}
    isSigningIn={isSigningIn}
    configurationError={getAuthConfigurationError()}
    demoAuthEnabled={demoAuthEnabled}
    demoAuthStatus={demoAuthStatus}
    passwordResetUrl={getPasswordResetUrl()}
    onContinueAsGuest={continueAsGuest}
    onGuestNavigate={continueAsGuest}
    onSignIn={handleMicrosoftSignIn}
    onDemoSignIn={handleDemoSignIn}
    onDemoRegister={handleDemoRegistration}
  />;

  return (
    <div className={`app-shell ${preferences.compactMode ? 'compact-mode' : ''}`}>
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand" aria-label="SKILLVERSE"><div className="brand-mark"><Sparkles size={19} /></div><div><strong>SKILLVERSE</strong><small>{isGuestDemo ? 'GUEST DEMO PREVIEW' : isDemoSession ? 'DEMO ACCOUNT' : 'ORGANIZATIONAL WORKSPACE'}</small></div><button className="icon-btn mobile-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={19} /></button></div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav">
          {navGroups.map((group) => <div className="nav-group" key={group.label}>
            <div className="nav-caption">{group.label}</div>
            {group.links.map(([label, Icon]) => <button key={label} className={`nav-item ${page === pageMap[label] ? 'active' : ''}`} onClick={() => navigate(pageMap[label])}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{label === 'Notifications' && unreadCount > 0 && <i className="nav-dot" />}</button>)}
          </div>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><Sparkles size={17} /></div><strong>Keep growing</strong><p>Your next skill is one lesson away.</p><button onClick={() => navigate('catalog')}>Explore courses <ArrowRight size={14} /></button></div>
          <button className="profile-mini profile-mini-button" onClick={() => setProfileMenuOpen((open) => !open)} aria-expanded={profileMenuOpen} aria-label="Open profile and account menu"><div className="avatar">{profile.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</div><div className="profile-info"><strong>{profile.displayName}</strong><small>{isGuestDemo ? `${role} preview · Guest` : `${role} · ${isDemoSession ? 'Demo account' : 'Organizational account'}`}</small></div><MoreHorizontal size={19} /></button>
        </div>
      </aside>
      {sidebarOpen && <button className="sidebar-scrim" onClick={() => setSidebarOpen(false)} aria-label="Close navigation" />}
      <main className="main-area">
        <header className="topbar">
          <button className="icon-btn menu-toggle" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="breadcrumb"><span>SKILLVERSE</span><ChevronRight size={14} /><strong>{pageTitle(page)}</strong>{isGuestDemo && <span className="guest-mode-badge">GUEST DEMO</span>}</div>
          <div className="topbar-actions"><label className="global-search"><Search size={16} /><input aria-label="Search courses" placeholder="Search anything..." value={globalSearch} onChange={(event) => { setGlobalSearch(event.target.value); setCourseSearch(event.target.value); if (event.target.value) navigate('catalog'); }} /><kbd>Ctrl K</kbd></label><button className="icon-btn notification-btn" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} onClick={() => navigate('notifications')}><Bell size={19} />{unreadCount > 0 && <i />}</button><button className="top-avatar top-avatar-button" onClick={() => setProfileMenuOpen((open) => !open)} aria-label="Open account menu">{profile.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</button></div>
        </header>
        <div className="page-content">
          {isGuestDemo && <div className="role-banner guest-preview-banner"><ShieldCheck size={17} /><span><b>Guest demo preview.</b> Colleague identities are display-only mock data; actions are simulated locally and do not grant protected API access.</span></div>}
          {renderPage()}
        </div>
        <footer className="app-footer"><span>SKILLVERSE <b>·</b> {isGuestDemo ? 'Guest preview · simulated sample data' : isDemoSession ? 'Demo account' : 'Organization account'}</span><span>Terms and privacy documents pending configuration</span></footer>
      </main>
      {profileMenuOpen && <>
        <button className="menu-dismiss" onClick={() => setProfileMenuOpen(false)} aria-label="Close account menu" />
        <section className="account-menu" aria-label="Profile and account menu">
          <div className="account-menu-header"><div className="avatar">{profile.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</div><div><b>{profile.displayName}</b><span>{account?.email}</span><small>{isGuestDemo ? `${role} preview · no account required` : `${role} · ${isDemoSession ? 'Demo account' : 'Microsoft Entra ID'}`}</small></div></div>
          {isGuestDemo && <div className="role-switcher"><label htmlFor="guest-role-preview">Guest role preview</label><select id="guest-role-preview" value={role} onChange={(event) => changeGuestPreview(event.target.value)}><option value="Student">Guest / Student Preview</option><option value="Instructor">Instructor Preview</option><option value="Administrator">Admin Preview</option></select><small>Preview roles only change sample UI. They grant no API or administrative access.</small></div>}
          <div className="account-menu-items">
            {['My Profile', 'Account Settings', 'Notification Preferences', 'Help and Support', 'About Learning Hub'].map((label, index) => {
              const Icon = [UserRound, Settings, Bell, LifeBuoy, CircleHelp][index];
              return <button key={label} onClick={() => navigate(pageMap[label])}><Icon size={16} />{label}</button>;
            })}
          </div>
          {isGuestDemo
            ? <button className="account-signout" onClick={openSignInOptions}><UserCog size={16} /> Sign in with an account</button>
            : <button className="account-signout" onClick={() => { setProfileMenuOpen(false); setLogoutConfirm(true); }}><LogOut size={16} /> Sign out</button>}
        </section>
      </>}
      {logoutConfirm && <div className="modal-backdrop" role="presentation"><section className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="logout-title"><div className="modal-icon"><LogOut size={19} /></div><h2 id="logout-title">Sign out of Learning Hub?</h2><p>{isDemoSession ? 'Your temporary demo session will be ended.' : 'You will be redirected to Microsoft Entra ID. Your sign-in session is managed by your organization.'}</p><div className="modal-actions"><Button variant="secondary" onClick={() => setLogoutConfirm(false)}>Cancel</Button><Button onClick={handleSignOut}>Sign out</Button></div></section></div>}
      {toast && <div className="toast"><CheckCircle2 size={18} />{toast}<button onClick={() => setToast('')}><X size={15} /></button></div>}
    </div>
  );

  function renderPage() {
    switch (page) {
      case 'dashboard': return <Dashboard onNavigate={navigate} onCourse={openCourse} role={role} displayName={profile.displayName} isGuestDemo={isGuestDemo} />;
      case 'catalog': return <Catalog courses={filteredCourses} search={courseSearch} setSearch={setCourseSearch} category={category} setCategory={setCategory} level={level} setLevel={setLevel} status={statusFilter} setStatus={setStatusFilter} onCourse={openCourse} alert={alert} onEnroll={enrollCourse} />;
      case 'course': return <CoursePage course={activeCourse} progress={progress} lessonsDone={doneLessons} lessonIndex={lessonIndex} setLessonIndex={setLessonIndex} onMark={markLesson} onEnroll={() => enrollCourse(activeCourse.id)} onBack={() => navigate('catalog')} />;
      case 'learning': return <MyLearning courses={allCourses} onCourse={openCourse} />;
      case 'assignments': return <Assignments assignments={assignmentsList} onOpen={(id) => { setSelectedAssignment(id); navigate('submission'); }} />;
      case 'submission': return <Submission assignment={assignment} selectedFile={selectedFile} setFile={setSelectedFile} comment={comment} setComment={setComment} onBack={() => navigate('assignments')} onSubmit={submitAssignment} alert={alert} />;
      case 'assessments': return <Assessments history={assessmentHistory} onStart={() => { if (quizSubmitted) setQuizAnswers({}); setQuizSubmitted(false); navigate('quiz'); }} />;
      case 'quiz': return <Quiz answers={quizAnswers} setAnswers={setQuizAnswers} onSubmit={submitQuiz} onSave={saveQuiz} />;
      case 'results': return <Results score={score} answers={quizAnswers} completedAt={assessmentHistory[0]?.completedAt} onRetry={() => navigate('assessments')} />;
      case 'certifications': return <Certifications courses={allCourses} displayName={profile.displayName} onDownload={downloadCertificate} onCourse={openCourse} />;
      case 'notifications': return <Notifications
        readIds={readNotifications}
        filter={notificationFilter}
        setFilter={setNotificationFilter}
        onReadAll={() => setReadNotifications(notifications.map((item) => item.title))}
        onRead={(title) => setReadNotifications((current) => current.includes(title) ? current : [...current, title])}
        onSettings={() => navigate('notification-settings')}
      />;
      case 'profile': return <ProfilePage profile={profile} account={account} role={role} isDemoSession={isDemoSession} isGuestDemo={isGuestDemo} onSave={saveProfile} />;
      case 'account-settings': return <AccountSettings account={account} role={role} isDemoSession={isDemoSession} isGuestDemo={isGuestDemo} onSignOut={() => isGuestDemo ? openSignInOptions() : setLogoutConfirm(true)} />;
      case 'notification-settings': return <NotificationSettings preferences={preferences} onChange={updatePreference} />;
      case 'help': return <HelpPage />;
      case 'about': return <AboutPage />;
      case 'access-denied': return <AccessDenied onBack={() => navigate('dashboard')} />;
      case 'instructor': return <Instructor alert={alert} />;
      case 'admin': return <><Admin onNavigate={navigate} /><BackgroundJobs alert={alert} /></>;
      case 'users': return <UsersPage isGuestDemo={isGuestDemo} />;
      case 'reports': return <Reports date={filterDate} setDate={setFilterDate} />;
      default: return <Dashboard onNavigate={navigate} onCourse={openCourse} role={role} displayName={profile.displayName} />;
    }
  }
}

function pageTitle(page) {
  return ({
    dashboard: 'Dashboard', catalog: 'Course catalog', course: 'Course details', learning: 'My learning',
    assignments: 'Assignment center', submission: 'Assignment submission', assessments: 'Assessments',
    quiz: 'Assessment in progress', results: 'Assessment results', certifications: 'My certifications',
    notifications: 'Notifications', instructor: 'Instructor dashboard', admin: 'Admin dashboard',
    users: 'User management', reports: 'Reports & analytics', profile: 'My Profile',
    'account-settings': 'Account Settings', 'notification-settings': 'Notification Preferences',
    help: 'Help and Support', about: 'About Learning Hub', 'access-denied': 'Access unavailable',
  })[page] || 'Dashboard';
}

function Login({
  email, setEmail, error, isSigningIn, configurationError, demoAuthEnabled, demoAuthStatus,
  passwordResetUrl, onSignIn, onDemoSignIn, onDemoRegister, onContinueAsGuest, onGuestNavigate,
}) {
  const [mode, setMode] = useState(demoLoginEnabledByBuild ? 'demo' : 'organization');
  const [demoAction, setDemoAction] = useState('login');
  const [emailError, setEmailError] = useState('');
  const [demoName, setDemoName] = useState('');
  const [demoNameError, setDemoNameError] = useState('');
  const [demoEmail, setDemoEmail] = useState('');
  const [demoPassword, setDemoPassword] = useState('');
  const [demoNotice, setDemoNotice] = useState('');
  const [demoRole, setDemoRole] = useState('Student');
  const [demoEmailError, setDemoEmailError] = useState('');
  const [demoPasswordError, setDemoPasswordError] = useState('');
  const [showDemoPassword, setShowDemoPassword] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const emailInput = React.useRef(null);
  const demoNameInput = React.useRef(null);
  const demoEmailInput = React.useRef(null);
  const resetDestination = (() => {
    try {
      const url = new URL(passwordResetUrl);
      return url.protocol === 'https:' ? url.href : '';
    } catch {
      return '';
    }
  })();
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (mode === 'organization') {
      const input = emailInput.current;
      if (!input?.checkValidity()) {
        setEmailError(input?.value ? 'Enter a valid organizational email address.' : 'Enter your organizational email address.');
        input?.focus();
        return;
      }
      setEmailError('');
      onSignIn(email.trim());
      return;
    }

    const nameInput = demoNameInput.current;
    const nameIsValid = demoAction !== 'register' || Boolean(nameInput?.value.trim());
    const input = demoEmailInput.current;
    const validEmail = input?.checkValidity();
    const hasPassword = demoPassword.length > 0;
    setDemoNameError(nameIsValid ? '' : 'Enter your name.');
    setDemoEmailError(!validEmail
      ? (input?.value ? 'Enter a valid email address.' : 'Enter your email address.')
      : '');
    setDemoPasswordError(!hasPassword
      ? (demoAction === 'register' ? 'Create a password.' : 'Enter your demo password.')
      : demoAction === 'register' && demoPassword.length < 12
        ? 'Use at least 12 characters for your password.'
        : demoAction === 'register' && demoPassword.length > 72
          ? 'Use no more than 72 characters for your password.'
          : demoPassword.length > 128 ? 'Use no more than 128 characters.' : '');
    if (!nameIsValid && demoAction === 'register') {
      nameInput?.focus();
      return;
    }
    if (!validEmail) {
      input?.focus();
      return;
    }
    if (!hasPassword || (demoAction === 'register' && (demoPassword.length < 12 || demoPassword.length > 72))) return;
    const password = demoPassword;
    setDemoPassword('');
    if (demoAction === 'register') {
      if (await onDemoRegister(demoName.trim(), demoEmail.trim(), password)) {
        setDemoAction('login');
        setDemoName('');
        setDemoPasswordError('');
        setDemoNotice('Your Student account was created. Sign in with your email and password.');
      }
    } else {
      onDemoSignIn(demoEmail.trim(), password, demoRole);
    }
  };
  return (
    <div className="login-screen">
      <div className="login-left">
        <div className="login-brand"><span className="skillverse-mark"><Sparkles size={20} /></span><span className="skillverse-wordmark">SKILLVERSE<small>LEARN. GROW. ACHIEVE.</small></span></div>
        <div className="login-hero">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR LEARNING UNIVERSE</div>
          <h1>Explore your potential.<br /><span>Shape your future.</span></h1>
          <p>One universe. Endless possibilities. Your journey to becoming future-ready starts here.</p>
          <div className="login-hero-actions">
            <button type="button" className="skillverse-cta skillverse-cta-primary" onClick={() => onGuestNavigate('catalog')}>Explore Skills <ArrowRight size={17} /></button>
            <button type="button" className="skillverse-cta skillverse-cta-secondary" onClick={() => setAssistantOpen(true)}><MessageSquareText size={17} /> Meet AI Assistant</button>
          </div>
          <div className="login-illustration"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="universe-glow" /><div className="illustration-card"><div className="ill-icon"><Cloud size={25} /></div><div><b>Cloud Foundations</b><small>Learning path · 68% complete</small></div><div className="ill-progress"><span /></div></div><div className="float-chip chip-a"><Award size={17} /> New achievement</div><div className="float-chip chip-b"><Zap size={16} /> 3 day streak</div></div>
          <div className="learning-achievements"><span><CheckCircle2 size={15} /> Learn at your pace</span><span><Award size={15} /> Celebrate every milestone</span></div>
        </div>
        <div className="login-left-footer">Explore as a guest, or sign in with Microsoft Entra ID or demo access</div>
      </div>
      <div className="login-right">
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <div className="form-kicker">WELCOME TO SKILLVERSE</div>
          <h2>Welcome back</h2>
          <div className="login-mode-switch" role="tablist" aria-label="Sign-in method">
            <button type="button" role="tab" aria-selected={mode === 'organization'} className={mode === 'organization' ? 'selected' : ''} onClick={() => { setMode('organization'); setEmailError(''); }}>Organization</button>
            <button type="button" role="tab" aria-selected={mode === 'demo'} className={`${mode === 'demo' ? 'selected' : ''} ${!demoAuthEnabled ? 'unavailable' : ''}`} onClick={() => { if (demoAuthEnabled) { setMode('demo'); setDemoAction('login'); setDemoNameError(''); setDemoEmailError(''); setDemoPasswordError(''); } }} disabled={!demoAuthEnabled}>Demo Login</button>
          </div>
          {demoAuthStatus === 'disabled' && <p className="demo-disabled-note">Demo sign-in is disabled by the Learning Hub API administrator.</p>}
          {demoAuthStatus === 'unavailable' && <p className="demo-disabled-note">The Learning Hub API could not confirm demo sign-in availability.</p>}
          {mode === 'organization' ? <>
            <p className="login-subtitle">Sign in securely with your organization account.</p>
            <label className="field-label" htmlFor="login-email">Organizational email address</label>
            <div className={`input-wrap ${emailError ? 'input-error' : ''}`}><Mail size={17} /><input ref={emailInput} id="login-email" type="email" autoComplete="username" value={email} onChange={(event) => { setEmail(event.target.value); setEmailError(''); }} placeholder="Enter your organizational email" aria-invalid={Boolean(emailError)} aria-describedby={emailError ? 'login-email-error' : undefined} required /></div>
            {emailError && <p className="field-error" id="login-email-error" role="alert">{emailError}</p>}
            <p className="identity-note"><ShieldCheck size={15} /> Your organization verifies your account and credentials on Microsoft sign-in.</p>
          </> : <>
            <p className="login-subtitle">{demoAction === 'register' ? 'Create a demo Student account with any personal email address.' : 'Use a demo account to preview a role-specific workspace.'}</p>
            <div className="login-mode-switch demo-action-switch" role="tablist" aria-label="Demo account action">
              <button type="button" role="tab" aria-selected={demoAction === 'login'} className={demoAction === 'login' ? 'selected' : ''} onClick={() => { setDemoAction('login'); setDemoNameError(''); setDemoEmailError(''); setDemoPasswordError(''); setDemoNotice(''); }}>Sign in</button>
              <button type="button" role="tab" aria-selected={demoAction === 'register'} className={demoAction === 'register' ? 'selected' : ''} onClick={() => { setDemoAction('register'); setDemoNameError(''); setDemoEmailError(''); setDemoPasswordError(''); setDemoNotice(''); }}>Create account</button>
            </div>
            {demoAction === 'register' ? <>
              <label className="field-label" htmlFor="demo-name">Name</label>
              <div className={`input-wrap ${demoNameError ? 'input-error' : ''}`}><UserRound size={17} /><input ref={demoNameInput} id="demo-name" type="text" autoComplete="name" maxLength={200} value={demoName} onChange={(event) => { setDemoName(event.target.value); setDemoNameError(''); }} placeholder="Enter your name" aria-invalid={Boolean(demoNameError)} aria-describedby={demoNameError ? 'demo-name-error' : undefined} required /></div>
              {demoNameError && <p className="field-error" id="demo-name-error" role="alert">{demoNameError}</p>}
            </> : <>
              <label className="field-label" htmlFor="demo-role">Demo role</label>
              <select id="demo-role" className="demo-role-select" value={demoRole} onChange={(event) => setDemoRole(event.target.value)}>
                <option value="Administrator">Admin</option>
                <option value="Instructor">Instructor</option>
                <option value="Student">Student</option>
              </select>
            </>}
            <label className="field-label" htmlFor="demo-email">Email address</label>
            <div className={`input-wrap ${demoEmailError ? 'input-error' : ''}`}><Mail size={17} /><input ref={demoEmailInput} id="demo-email" type="email" autoComplete="username" value={demoEmail} onChange={(event) => { setDemoEmail(event.target.value); setDemoEmailError(''); }} placeholder="you@example.com" aria-invalid={Boolean(demoEmailError)} aria-describedby={demoEmailError ? 'demo-email-error' : undefined} required /></div>
            {demoEmailError && <p className="field-error" id="demo-email-error" role="alert">{demoEmailError}</p>}
            <label className="field-label" htmlFor="demo-password">{demoAction === 'register' ? 'Create password' : 'Password'}</label>
            <div className={`input-wrap demo-password-wrap ${demoPasswordError ? 'input-error' : ''}`}><LockKeyhole size={17} /><input id="demo-password" type={showDemoPassword ? 'text' : 'password'} autoComplete={demoAction === 'register' ? 'new-password' : 'current-password'} minLength={demoAction === 'register' ? 12 : undefined} maxLength={demoAction === 'register' ? 72 : 128} value={demoPassword} onChange={(event) => { setDemoPassword(event.target.value); setDemoPasswordError(''); }} placeholder={demoAction === 'register' ? '12–72 characters' : 'Enter your demo password'} aria-invalid={Boolean(demoPasswordError)} aria-describedby={demoPasswordError ? 'demo-password-error' : undefined} required /><button className="password-visibility" type="button" onClick={() => setShowDemoPassword((visible) => !visible)} aria-label={showDemoPassword ? 'Hide password' : 'Show password'}>{showDemoPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
            {demoPasswordError && <p className="field-error" id="demo-password-error" role="alert">{demoPasswordError}</p>}
            <p className="identity-note"><ShieldCheck size={15} /> {demoAction === 'register' ? 'New demo accounts receive Student access. Use an account password you do not use elsewhere.' : 'Demo access is temporary and uses sample portal data.'}</p>
          </>}
          {demoNotice && <div className="login-success" role="status">{demoNotice}</div>}
          {error && error !== configurationError && <div className="login-error" role="alert" aria-live="assertive">{error}</div>}
          <button className="button button-primary login-submit" type="submit" disabled={isSigningIn || (mode === 'organization' && Boolean(configurationError))}>
            {isSigningIn ? <><span className="login-spinner" /> {mode === 'organization' ? 'Connecting to Microsoft…' : demoAction === 'register' ? 'Creating account…' : 'Signing in…'}</> : <>{mode === 'organization' ? 'Sign in with organizational account' : demoAction === 'register' ? 'Create demo account' : 'Sign in to demo workspace'} <ArrowRight size={17} /></>}
          </button>
          {mode === 'organization' ? <>
            {resetDestination
              ? <a className="button button-secondary recovery-provider-link" href={resetDestination} target="_blank" rel="noopener noreferrer">Forgot password? Continue to your organization’s reset service</a>
              : <p className="recovery-note">Password recovery is managed by your organization. Contact your administrator; no recovery service is configured here.</p>}
            {configurationError && <div className="login-error" role="alert">{configurationError}</div>}
          </> : <p className="recovery-note">{demoAuthEnabled ? 'Demo passwords are hashed and checked by the Learning Hub API. Personal-email demo accounts are not connected to Microsoft Entra ID.' : demoAuthStatus === 'disabled' ? 'Demo sign-in is disabled by the Learning Hub API.' : 'Demo sign-in cannot be used until the Learning Hub API is available.'}</p>}
          <button type="button" className="button button-secondary recovery-provider-link" onClick={onContinueAsGuest}>Continue without signing in as Guest</button>
          <div className="divider"><span>{mode === 'organization' ? 'organization-managed credentials' : 'temporary preview access'}</span></div>
          <div className="login-terms">Terms: pending configuration <span>·</span> Privacy statement: pending configuration</div>
        </form>
        <div className="login-copyright">© 2026 SKILLVERSE <span>·</span> Organizational access</div>
      </div>
      {assistantOpen && <div className="assistant-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAssistantOpen(false); }}><section className="assistant-preview" role="dialog" aria-modal="true" aria-labelledby="assistant-preview-title"><button type="button" className="assistant-close" aria-label="Close assistant preview" onClick={() => setAssistantOpen(false)}><X size={18} /></button><div className="assistant-preview-icon"><Sparkles size={20} /></div><div className="assistant-preview-kicker">SKILLVERSE GUIDE · PREVIEW</div><h2 id="assistant-preview-title">What would you like to learn?</h2><p>This sample guide can point you to the right part of the portal. AI recommendations are not connected in this preview.</p><button type="button" className="assistant-suggestion" onClick={() => onGuestNavigate('catalog')}>Help me discover a learning path <ArrowRight size={16} /></button><button type="button" className="assistant-suggestion" onClick={() => onGuestNavigate('assessments')}>Show me available assessments <ArrowRight size={16} /></button></section></div>}
    </div>
  );
}

function authErrorMessage(error) {
  if (error?.code === 'INVALID_DEMO_CREDENTIALS') return 'The demo email, password, or selected role is incorrect.';
  if (error?.code === 'DEMO_ACCOUNT_EXISTS') return 'An account already uses this email. Switch to Sign in or use another address.';
  if (error?.code === 'INVALID_DEMO_REGISTRATION') return error.message;
  if (error?.code === 'DEMO_AUTH_DISABLED') return 'Demo sign-in is disabled or not configured by your administrator.';
  if (error?.code === 'ACCOUNT_PENDING') return 'Your account is awaiting administrator approval. Contact your Learning Hub administrator.';
  if (error?.code === 'ACCOUNT_DISABLED') return 'Your Learning Hub account is disabled. Contact your administrator.';
  if (error?.status === 401) return 'Your sign-in session has expired. Sign in again to continue.';
  if (error?.status === 403) return 'Your account is not authorized or has not been provisioned for Learning Hub. Contact your administrator.';
  if (error?.status === 404) return 'The Learning Hub account service was not found. Contact your administrator.';
  if (error?.message?.includes('not configured')) return error.message;
  if (error?.status === 0 || error?.status >= 500) return 'The Learning Hub service is temporarily unavailable. Try again later or contact your administrator.';
  if (error?.code?.startsWith('DEMO_') && error.message) return error.message;
  if (error?.errorCode === 'user_cancelled') return 'Microsoft sign-in was canceled. You can try again when ready.';
  if (error?.errorCode === 'interaction_in_progress') return 'A Microsoft sign-in request is already in progress. Complete it or reload the page to try again.';
  return 'Microsoft sign-in could not be completed. Check your organization account or contact your administrator.';
}

function PageHeader({ eyebrow, title, description, action }) {
  return <div className="page-header"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;
}
function Button({ children, variant = 'primary', onClick, icon: Icon, className = '', ...props }) { return <button className={`button button-${variant} ${className}`} onClick={onClick} {...props}>{Icon && <Icon size={16} />}{children}</button>; }
function ProgressBar({ value, color = 'blue' }) { return <div className={`progress-track ${color}`}><span style={{ width: `${value}%` }} /></div>; }
function StatCard({ icon: Icon, label, value, trend, color = 'blue', footnote }) {
  return <div className="stat-card"><div className={`stat-icon ${color}`}><Icon size={19} /></div><div className="stat-copy"><span>{label}</span><strong>{value}</strong>{trend && <small className="stat-trend"><span>↗ {trend}</span> vs last month</small>}{footnote && <small className="stat-footnote">{footnote}</small>}</div></div>;
}
function CourseArt({ course, large = false }) { return <div className={`course-art art-${course.color} ${large ? 'art-large' : ''}`}><span className="art-shape shape-one" /><span className="art-shape shape-two" /><span className="art-code">{course.code}</span><span className="art-icon">{course.icon}</span><span className="art-tag">MICROSOFT LEARN</span></div>; }
function CourseCard({ course, onCourse, alert }) {
  const instructor = colleaguesById[course.instructorId];
  return <article className="course-card"><CourseArt course={course} /><div className="course-card-body"><div className="course-meta"><span className="tag">{course.category}</span><span className="difficulty">{course.difficulty}</span></div><h3>{course.title}</h3><div className="course-code">{course.code}</div><p>{course.description}</p><div className="course-details"><span><Clock3 size={14} />{course.duration}</span><span><Users size={14} />{instructor.displayName}</span></div>{course.enrolled ? <div className="course-progress"><div><span>Your progress</span><b>{course.progress}%</b></div><ProgressBar value={course.progress} /></div> : <div className="course-progress course-open"><span>Ready when you are</span></div>}<div className="course-card-actions">{course.enrolled ? <Button variant="secondary" onClick={() => onCourse(course.id)}>Continue learning <ArrowRight size={15} /></Button> : <Button onClick={() => { onCourse(course.id); alert(`Previewing ${course.title}`); }}>View course <ArrowRight size={15} /></Button>}</div></div></article>;
}

function Dashboard({ onNavigate, onCourse, role, displayName, isGuestDemo }) {
  const enrolled = courses.filter((course) => course.enrolled && course.progress > 0);
  const featuredCourse = courses.find((course) => course.id === 'az900');
  const firstName = displayName.split(' ')[0] || 'Learner';
  return <div className="dashboard-home">
    {!isGuestDemo && role !== 'Student' && <div className="role-banner"><ShieldCheck size={17} /><span><b>{role} access assigned by Learning Hub.</b> Page access is restricted by your application role.</span></div>}
    <section className="dashboard-hero">
      <div className="dashboard-hero-copy">
        <span className="dashboard-hero-kicker"><Sparkles size={14} /> YOUR LEARNING SPACE <i /> {role.toUpperCase()} {isGuestDemo ? 'PREVIEW' : 'WORKSPACE'}</span>
        <h1>Good morning,<br /><span>{firstName}.</span></h1>
        <p>{isGuestDemo ? 'Your next big skill starts here. Explore your learning journey with this local demo preview.' : 'A little progress each day adds up. Pick up where you left off and keep moving forward.'}</p>
        <div className="dashboard-hero-actions">
          <Button className="hero-primary-action" icon={Play} onClick={() => onCourse(featuredCourse.id)}>Continue learning</Button>
          <button className="hero-text-action" onClick={() => onNavigate('catalog')}>Explore catalog <ArrowRight size={15} /></button>
        </div>
        <div className="dashboard-hero-proof"><span><CheckCircle2 size={15} /> 3-day learning streak</span><i /> <span><Award size={15} /> 1 certification earned</span></div>
      </div>
      <div className="dashboard-hero-art" aria-label={`Featured course ${featuredCourse.title}`}>
        <div className="hero-orbit hero-orbit-one" /><div className="hero-orbit hero-orbit-two" />
        <div className="hero-float-badge"><span><Zap size={15} /></span><div><b>You're on a roll</b><small>Keep your momentum going</small></div></div>
        <article className="hero-feature-card">
          <div className="hero-feature-top"><span className="hero-feature-icon"><Cloud size={18} /></span><span className="hero-feature-label">FEATURED LEARNING PATH</span><MoreHorizontal size={17} /></div>
          <span className="hero-feature-code">{featuredCourse.code} <i /> {featuredCourse.difficulty}</span>
          <h2>{featuredCourse.title}</h2>
          <p>Build your cloud confidence, one lesson at a time.</p>
          <div className="hero-feature-progress"><div><span>YOUR PROGRESS</span><b>{featuredCourse.progress}%</b></div><div className="hero-progress-track"><span style={{ width: `${featuredCourse.progress}%` }} /></div></div>
          <button aria-label={`Continue ${featuredCourse.title}`} onClick={() => onCourse(featuredCourse.id)}><ArrowRight size={17} /></button>
        </article>
        <div className="hero-achievement"><span><Award size={18} /></span><div><b>Achievement unlocked</b><small>Azure AI Fundamentals</small></div><CheckCircle2 size={16} /></div>
      </div>
      <div className="dashboard-hero-glow" />
    </section>
    <div className="dashboard-section-heading"><div><span className="eyebrow">YOUR OVERVIEW</span><h2>A snapshot of your progress</h2></div><button onClick={() => onNavigate('assignments')}><CalendarDays size={15} /> View my schedule <ArrowRight size={14} /></button></div>
    <div className="stats-grid dashboard-stats"><StatCard icon={BookOpen} label="Enrolled courses" value="4" trend="2" /><StatCard icon={Play} label="In progress" value="2" color="purple" trend="12%" /><StatCard icon={CheckCircle2} label="Completed" value="1" color="green" footnote="Keep the momentum going" /><StatCard icon={FileText} label="Pending assignments" value="2" color="orange" footnote="Next due Nov 28" /><StatCard icon={CalendarDays} label="Upcoming assessments" value="1" color="purple" footnote="Next Nov 27" /><StatCard icon={Award} label="Certifications earned" value="1" color="green" footnote="Azure AI Fundamentals" /></div>
    <div className="dashboard-grid"><section className="panel progress-panel"><div className="panel-heading"><div><div className="eyebrow">YOUR JOURNEY</div><h2>My learning progress</h2></div><button className="link-button" onClick={() => onNavigate('learning')}>View all <ArrowRight size={15} /></button></div><div className="journey-progress"><div className="progress-ring"><div><b>42%</b><small>overall</small></div></div><div className="journey-copy"><strong>You're building great habits.</strong><p>You've completed <b>1 of 4</b> courses. Keep it up!</p><div className="mini-legend"><span><i className="legend-blue" /> In progress <b>2</b></span><span><i className="legend-green" /> Completed <b>1</b></span><span><i className="legend-grey" /> Not started <b>1</b></span></div></div></div><div className="course-progress-list">{enrolled.slice(0, 3).map((course) => <div className="progress-course-row" key={course.id}><div className={`tiny-course-icon art-${course.color}`}>{course.icon}</div><div className="progress-course-info"><div><b>{course.title}</b><span>{course.progress}%</span></div><ProgressBar value={course.progress} /></div><button className="icon-btn" onClick={() => onCourse(course.id)} aria-label={`Continue ${course.title}`}><ArrowRight size={16} /></button></div>)}</div></section>
      <section className="panel deadline-panel"><div className="panel-heading"><div><div className="eyebrow">STAY ON TRACK</div><h2>Upcoming deadlines</h2></div><button className="icon-btn" onClick={() => onNavigate('assignments')} aria-label="More deadlines"><MoreHorizontal size={19} /></button></div><div className="deadline-highlight"><div className="deadline-date"><b>28</b><span>NOV</span></div><div><span className="deadline-type">ASSIGNMENT</span><h3>Cloud architecture diagram</h3><p>Azure Fundamentals · Due in 2 days</p></div></div><div className="deadline-item"><div className="deadline-bullet purple-bullet" /><div><b>Azure Fundamentals assessment</b><span>Nov 27 · 10:00 AM</span></div><span className="due-pill">Tomorrow</span></div><div className="deadline-item"><div className="deadline-bullet green-bullet" /><div><b>Identity & access review</b><span>Azure Administrator · Nov 30</span></div></div><button className="deadline-footer" onClick={() => onNavigate('assignments')}>See all deadlines <ArrowRight size={14} /></button></section>
      <section className="panel recommended-panel"><div className="panel-heading"><div><div className="eyebrow">PICKED FOR YOU</div><h2>Recommended courses</h2></div><button className="link-button" onClick={() => onNavigate('catalog')}>Explore catalog <ArrowRight size={15} /></button></div><div className="recommended-grid">{courses.filter((course) => !course.enrolled).slice(0, 2).map((course) => <div className="recommend-card" key={course.id}><CourseArt course={course} /><div className="recommend-copy"><span className="tag">{course.category}</span><h3>{course.title}</h3><p>{course.duration} · {course.difficulty}</p><button onClick={() => onCourse(course.id)}>Explore course <ArrowRight size={14} /></button></div></div>)}</div></section>
      <section className="panel activity-panel"><div className="panel-heading"><div><div className="eyebrow">THE LATEST</div><h2>Recent activity</h2></div><button className="icon-btn" aria-label="Go to my learning" onClick={() => onNavigate('learning')}><MoreHorizontal size={19} /></button></div><div className="activity-list"><ActivityRow icon={CheckCircle2} color="green" title="Lesson completed" text="Cloud deployment models · Azure Fundamentals" colleagueId="kranthi-reddy" time="Today, 9:42 AM" /><ActivityRow icon={FileCheck2} color="blue" title="Assignment submitted" text="AI responsible use reflection" colleagueId="piyushi-gupta" time="Yesterday" /><ActivityRow icon={Award} color="orange" title="Certification earned" text="Azure AI Fundamentals" colleagueId="piyushi-gupta" time="Nov 18" /></div></section></div>
  </div>;
}
function ActivityRow({ icon: Icon, color, title, text, colleagueId, time }) { const colleague = colleaguesById[colleagueId]; return <div className="activity-row"><div className={`activity-icon ${color}`}><Icon size={16} /></div><div><b>{title}</b><p>{text}</p><small>{colleague.displayName} · {colleague.email}</small></div><time>{time}</time></div>; }

function Catalog({ courses: visibleCourses, search, setSearch, category, setCategory, level, setLevel, status, setStatus, onCourse, alert }) {
  return <><PageHeader eyebrow="EXPLORE & GROW" title="Course catalog" description="Find your next skill, explore a new path, and learn at your own pace." action={<div className="catalog-count"><strong>{visibleCourses.length}</strong><span>courses available</span></div>} /><div className="catalog-toolbar"><label className="catalog-search"><Search size={17} /><input placeholder="Search courses or certification..." value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ K</kbd></label><div className="filter-select"><Filter size={15} /><select value={category} onChange={(event) => setCategory(event.target.value)}><option>All categories</option><option>Cloud</option><option>Security</option><option>AI & data</option><option>Architecture</option><option>Networking</option><option>DevOps</option></select><ChevronDown size={14} /></div><select className="select-simple" value={level} onChange={(event) => setLevel(event.target.value)}><option>All levels</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select><select className="select-simple" value={status} onChange={(event) => setStatus(event.target.value)}><option>All courses</option><option>Enrolled</option><option>Not enrolled</option></select></div><div className="catalog-section-heading"><div><span className="eyebrow">LEARN SOMETHING NEW</span><h2>Explore all courses <span>{visibleCourses.length}</span></h2></div><button className="link-button" onClick={() => { setSearch(''); setCategory('All categories'); setLevel('All levels'); setStatus('All courses'); }}>Clear filters <X size={14} /></button></div>{visibleCourses.length ? <div className="catalog-grid">{visibleCourses.map((course) => <CourseCard key={course.id} course={course} onCourse={onCourse} alert={alert} />)}</div> : <div className="empty-state"><Search size={28} /><h3>No courses found</h3><p>Try a different search or update your filters.</p></div>}</>;
}

function CoursePage({ course, progress, lessonsDone, lessonIndex, setLessonIndex, onMark, onEnroll, onBack }) {
  const lesson = lessons[lessonIndex] || lessons[0];
  const instructor = colleaguesById[course.instructorId];
  const [activeTab, setActiveTab] = useState('Overview');
  const modules = [
    { title: 'Module 1 · Cloud concepts', lessons: lessons.slice(0, 3), startIndex: 0 },
    { title: 'Module 2 · Azure architecture and services', lessons: lessons.slice(3, 5), startIndex: 3 },
    { title: 'Module 3 · Security, privacy, and pricing', lessons: lessons.slice(5), startIndex: 5 },
  ];

  return (
    <>
      <button className="back-link" onClick={onBack}><ArrowLeft size={15} /> Course catalog</button>
      <div className="course-hero">
        <CourseArt course={course} large />
        <div className="course-hero-copy">
          <div className="course-meta"><span className="tag">{course.category}</span><span className="difficulty">{course.difficulty}</span><span className="code-pill">{course.code}</span></div>
          <h1>{course.title}</h1>
          <p>{course.description}</p>
          <div className="hero-instructor"><div className="avatar avatar-small">{instructor.displayName.split(' ').map((part) => part[0]).join('')}</div><span>Created by <b>{instructor.displayName}</b></span><span className="hero-dot">·</span><span><Clock3 size={14} /> {course.duration}</span></div>
          <div className="hero-actions">
            <Button icon={course.enrolled ? Play : Plus} onClick={() => course.enrolled ? setActiveTab('Curriculum') : onEnroll()}>{course.enrolled ? 'Continue learning' : 'Enroll in course'}</Button>
            <Button variant="secondary" icon={Download} onClick={() => window.alert('Course guide download is simulated in this demo.')}>Download course guide</Button>
          </div>
        </div>
      </div>
      <div className="course-stats-strip">
        <div><b>{course.duration}</b><span>Total learning time</span></div>
        <div><b>6 lessons</b><span>Across 3 modules</span></div>
        <div><b>{course.difficulty}</b><span>Skill level</span></div>
        <div><b>Certificate</b><span>Upon completion</span></div>
        <div className="hero-progress"><span>Your progress <b>{course.enrolled ? progress : course.progress}%</b></span><ProgressBar value={course.enrolled ? progress : course.progress} /></div>
      </div>
      <div className="tabs course-tabs">
        {['Overview', 'Curriculum', 'Resources'].map((tab) => <button key={tab} className={activeTab === tab ? 'selected' : ''} onClick={() => setActiveTab(tab)}>{tab}{tab === 'Curriculum' && <span className="tab-count">6</span>}</button>)}
      </div>
      <div className="course-detail-layout">
        <section className="course-main-content">
          {activeTab === 'Overview' && (
            <>
              <div className="panel course-overview">
                <div className="eyebrow">ABOUT THIS COURSE</div>
                <h2>Build your skills with confidence</h2>
                <p>{course.description} This guided learning experience combines practical exercises, expert instruction, and knowledge checks to help you apply what you learn.</p>
                <h3>What you'll learn</h3>
                <div className="objective-grid">
                  <span><Check size={16} /> Explain core cloud concepts and benefits</span>
                  <span><Check size={16} /> Describe Azure services and architecture</span>
                  <span><Check size={16} /> Understand security, privacy, and compliance</span>
                  <span><Check size={16} /> Identify pricing and support options</span>
                </div>
              </div>
              <div className="panel preview-panel">
                <div className="panel-heading"><div><div className="eyebrow">PICK UP WHERE YOU LEFT OFF</div><h2>Continue learning</h2></div><span className="lesson-counter">Lesson {lessonIndex + 1} of {lessons.length}</span></div>
                <LessonPlayer lesson={lesson} index={lessonIndex} />
                <LessonControls lessonIndex={lessonIndex} setLessonIndex={setLessonIndex} done={lessonsDone.includes(lessonIndex)} onMark={onMark} />
              </div>
            </>
          )}
          {activeTab === 'Curriculum' && (
            <div className="panel curriculum-panel">
              <div className="panel-heading"><div><div className="eyebrow">COURSE CONTENT</div><h2>Course curriculum</h2></div><span className="lesson-counter">{lessonsDone.length} of 6 completed</span></div>
              {modules.map((module) => (
                <div className="curriculum-module" key={module.title}>
                  <div className="module-title"><b>{module.title}</b><span>{module.lessons.length} {module.lessons.length === 1 ? 'lesson' : 'lessons'}</span></div>
                  {module.lessons.map((item, index) => {
                    const realIndex = module.startIndex + index;
                    return <button className="lesson-row" key={item.title} onClick={() => { setLessonIndex(realIndex); setActiveTab('Overview'); }}>
                      <span className={`lesson-status ${lessonsDone.includes(realIndex) ? 'is-done' : ''}`}>{lessonsDone.includes(realIndex) ? <Check size={14} /> : item.type === 'video' ? <Play size={13} /> : <FileText size={13} />}</span>
                      <span>{item.title}<small>{item.duration}</small></span><ArrowRight size={15} />
                    </button>;
                  })}
                </div>
              ))}
            </div>
          )}
          {activeTab === 'Resources' && (
            <div className="panel resource-panel">
              <div className="eyebrow">DOWNLOADABLE MATERIALS</div><h2>Course resources</h2>
              <ResourceRow icon={FileText} title="Azure Fundamentals course guide" info="PDF · 2.4 MB" />
              <ResourceRow icon={FileText} title="Cloud concepts reference sheet" info="PDF · 840 KB" />
              <ResourceRow icon={Download} title="Practice exercises" info="ZIP · 1.2 MB" />
            </div>
          )}
        </section>
        <aside className="course-sidebar">
          <div className="panel instructor-panel">
            <div className="eyebrow">YOUR INSTRUCTOR</div>
            <div className="instructor-card"><div className="instructor-avatar">{instructor.displayName.split(' ').map((part) => part[0]).join('')}</div><div><b>{instructor.displayName}</b><span>Cloud solutions architect</span></div></div>
            <p>Helping learners build real-world skills through clear, practical lessons.</p>
            <button className="link-button"><MessageSquareText size={14} /> Ask a question</button>
          </div>
          <div className="panel course-progress-side">
            <div className="eyebrow">YOUR PROGRESS</div>
            <div className="side-progress-number">{course.enrolled ? progress : course.progress}<small>%</small></div>
            <ProgressBar value={course.enrolled ? progress : course.progress} />
            <p>{lessonsDone.length} of 6 lessons completed</p>
            <div className="certificate-side"><Award size={18} /><span>Earn a certificate<br /><small>Complete all lessons</small></span><LockKeyhole size={15} /></div>
          </div>
        </aside>
      </div>
    </>
  );
}
function LessonPlayer({ lesson, index }) { return <div className={`lesson-player player-${lesson.type}`}><div className="player-glow" /><div className="player-center">{lesson.type === 'video' ? <button className="play-large" aria-label="Play lesson"><Play size={25} fill="currentColor" /></button> : lesson.type === 'document' ? <FileText size={47} /> : <CircleHelp size={47} />}<span>{lesson.type === 'video' ? 'Video lesson' : lesson.type === 'document' ? 'Learning resource' : 'Knowledge check'}</span></div><div className="player-label">LESSON {fmt(index + 1)} <span>·</span> {lesson.duration.toUpperCase()}</div><div className="player-controls"><span><Play size={13} /> 00:00</span><div className="player-seek"><span /></div><span>04:32</span><span>⚙</span><span>⛶</span></div></div>; }
function LessonControls({ lessonIndex, setLessonIndex, done, onMark }) { return <div className="lesson-controls"><button className="button button-ghost" onClick={() => setLessonIndex(Math.max(0, lessonIndex - 1))} disabled={lessonIndex === 0}><ChevronLeft size={16} /> Previous lesson</button><div>{done ? <span className="completed-label"><CheckCircle2 size={16} /> Completed</span> : <Button variant="secondary" onClick={onMark}>Mark as complete <Check size={15} /></Button>}<button className="button button-primary" onClick={() => setLessonIndex(Math.min(lessons.length - 1, lessonIndex + 1))} disabled={lessonIndex === lessons.length - 1}>Next lesson <ChevronRight size={16} /></button></div></div>; }
function ResourceRow({ icon: Icon, title, info }) { return <div className="resource-row"><div className="resource-icon"><Icon size={19} /></div><div><b>{title}</b><span>{info}</span></div><button className="icon-btn" aria-label={`Download ${title}`}><Download size={17} /></button></div>; }

function MyLearning({ courses: courseList, onCourse }) {
  const [filter, setFilter] = useState('All courses');
  const myCourses = courseList.filter((course) => course.enrolled);
  const inProgressCount = myCourses.filter((course) => course.progress > 0 && course.progress < 100).length;
  const completedCount = myCourses.filter((course) => course.progress === 100).length;
  const notStartedCount = myCourses.filter((course) => course.progress === 0).length;
  const visibleCourses = myCourses.filter((course) => filter === 'All courses' || (filter === 'In progress' ? course.progress > 0 && course.progress < 100 : filter === 'Completed' ? course.progress === 100 : course.progress === 0));
  return (
    <>
      <PageHeader eyebrow="YOUR LEARNING SPACE" title="My learning" description="All your learning paths, progress, and next steps in one place." action={<Button icon={Plus} onClick={() => onCourse('az900')}>Find a course</Button>} />
      <div className="learning-summary"><div><b>{myCourses.length}</b><span>Enrolled</span></div><div><b>{inProgressCount}</b><span>In progress</span></div><div><b>{completedCount}</b><span>Completed</span></div><div><b>{notStartedCount}</b><span>Not started</span></div><div className="learning-summary-tip"><Sparkles size={19} /><span><b>You're on a roll!</b><small>3 day learning streak</small></span></div></div>
      <div className="tabs learning-tabs">{['All courses', 'In progress', 'Completed', 'Not started'].map((item) => <button key={item} className={filter === item ? 'selected' : ''} onClick={() => setFilter(item)}>{item}</button>)}</div>
      {visibleCourses.length ? (
        <div className="learning-list">{visibleCourses.map((course) => (
          <article className="learning-row" key={course.id}>
            <CourseArt course={course} />
            <div className="learning-row-main"><div className="course-meta"><span className="tag">{course.category}</span><span className="difficulty">{course.difficulty}</span></div><h3>{course.title}</h3><p>{colleaguesById[course.instructorId].displayName} <span>·</span> {course.duration}</p><div className="learning-row-progress"><ProgressBar value={course.progress} /><span>{course.progress}%</span></div></div>
            <div className={`status-pill status-${course.progress === 100 ? 'completed' : course.progress === 0 ? 'notstarted' : 'progress'}`}><i />{course.progress === 100 ? 'Completed' : course.progress === 0 ? 'Not started' : 'In progress'}</div>
            <Button variant="secondary" onClick={() => onCourse(course.id)}>{course.progress ? 'Continue' : 'Start course'} <ArrowRight size={15} /></Button>
          </article>
        ))}</div>
      ) : <div className="empty-state"><BookOpen size={27} /><h3>No courses in this view</h3><p>Choose another filter to see your courses.</p></div>}
    </>
  );
}

function Assignments({ assignments: items, onOpen }) {
  const [filter, setFilter] = useState('All assignments');
  const [showHistory, setShowHistory] = useState(false);
  const sourceItems = showHistory ? items.filter((item) => ['Submitted', 'Under Review', 'Graded', 'Rejected'].includes(item.status)) : items;
  const visible = sourceItems.filter((item) => filter === 'All assignments' || item.status === filter);
  return (
    <>
      <PageHeader eyebrow={showHistory ? 'SUBMISSION HISTORY' : 'YOUR WORKSPACE'} title={showHistory ? 'Assignment history' : 'Assignment center'} description="Keep track of your coursework, submission status, and upcoming deadlines." action={<Button variant="secondary" icon={Clock3} onClick={() => { setShowHistory((current) => !current); setFilter('All assignments'); }}>{showHistory ? 'Back to assignments' : 'Assignment history'}</Button>} />
      {!showHistory && <div className="stats-grid assignment-stats"><StatCard icon={FileText} label="Total assignments" value={String(items.length)} /><StatCard icon={Clock3} label="Due soon" value="2" color="orange" /><StatCard icon={CheckCircle2} label="Submitted" value={String(items.filter((item) => item.status === 'Submitted').length)} color="green" /><StatCard icon={Award} label="Graded" value={String(items.filter((item) => item.status === 'Graded').length)} color="purple" /></div>}
      <div className="panel assignments-panel">
        <div className="panel-heading"><div><div className="eyebrow">COURSEWORK</div><h2>{showHistory ? 'Past submissions' : 'Your assignments'} <span className="count-badge">{visible.length}</span></h2></div><select className="select-simple" value={filter} onChange={(event) => setFilter(event.target.value)}>{['All assignments', 'Not Started', 'In Progress', 'Submitted', 'Under Review', 'Graded', 'Rejected'].map((status) => <option key={status}>{status}</option>)}</select></div>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>ASSIGNMENT</th><th>COURSE</th><th>LEARNER</th><th>DUE DATE</th><th>STATUS</th><th></th></tr></thead><tbody>{visible.map((item) => { const learner = colleaguesById[item.studentId]; return <tr key={item.id}><td><div className="assignment-title"><div className={`assignment-icon assign-${item.status.replace(/\s+/g, '').toLowerCase()}`}><FileText size={17} /></div><span><b>{item.title}</b><small>Assignment · Practical task</small></span></div></td><td>{item.course}</td><td><span>{learner.displayName}<small>{learner.email}</small></span></td><td><span className={item.status === 'In Progress' || item.status === 'Not Started' ? 'due-soon' : ''}>{item.due}</span></td><td><StatusPill status={item.status} /></td><td><button className="table-action" onClick={() => onOpen(item.id)}>{item.status === 'Not Started' ? 'Start' : item.status === 'In Progress' ? 'Continue' : 'View'} <ArrowRight size={14} /></button></td></tr>; })}</tbody></table></div>
      </div>
      {!showHistory && <div className="assignment-tip"><Sparkles size={17} /><span>Tip: Submit your work early to leave time for feedback and revisions.</span></div>}
    </>
  );
}
function StatusPill({ status }) { const key = status.toLowerCase().replace(/\s+/g, ''); return <span className={`status-pill status-${key}`}><i />{status}</span>; }
function Submission({ assignment, selectedFile, setFile, comment, setComment, onBack, onSubmit, alert }) {
  const chooseFile = (file) => {
    if (file.size > 25 * 1024 * 1024) return alert('Files must be 25 MB or smaller.');
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx', 'pptx', 'zip'].includes(extension)) return alert('Upload a PDF, DOCX, PPTX, or ZIP file.');
    setFile(file);
  };
  const fileInput = (event) => { const file = event.target.files?.[0]; if (file) chooseFile(file); };
  return <><button className="back-link" onClick={onBack}><ArrowLeft size={15} /> Assignment center</button><PageHeader eyebrow="ASSIGNMENT SUBMISSION" title={assignment.title} description={assignment.course} action={<StatusPill status={assignment.status} />} /><div className="submission-grid"><section className="panel assignment-instructions"><div className="panel-heading"><div><div className="eyebrow">YOUR TASK</div><h2>Assignment instructions</h2></div><span className="due-date-box"><CalendarDays size={15} /> Due {assignment.due}</span></div><p>{assignment.detail}</p><h3>Submission requirements</h3><ul><li>Include your name and course in the document.</li><li>Explain your decisions clearly and reference course materials.</li><li>Upload one file in PDF, DOCX, PPTX, or ZIP format.</li></ul><div className="assignment-rubric"><b><ShieldCheck size={17} /> How your work will be assessed</b><span>Accuracy and completeness <strong>40%</strong></span><span>Application of course concepts <strong>35%</strong></span><span>Clarity and presentation <strong>25%</strong></span></div></section><form className="panel upload-panel" onSubmit={onSubmit}><div className="eyebrow">SUBMIT YOUR WORK</div><h2>Upload assignment</h2><p>Choose a file from your device. Accepted formats: PDF, DOCX, PPTX, ZIP (max 25 MB).</p><label className={`upload-dropzone ${selectedFile ? 'has-file' : ''}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files?.[0]; if (file) chooseFile(file); }}><input type="file" accept=".pdf,.docx,.pptx,.zip" onChange={fileInput} /><span className="upload-icon">{selectedFile ? <FileCheck2 size={22} /> : <Upload size={22} />}</span><b>{selectedFile ? selectedFile.name : 'Drop your file here'}</b><span>{selectedFile ? `${(selectedFile.size / 1024 / 1024).toFixed(2)} MB · Ready to submit` : <>or <em>browse files</em></>}</span></label>{selectedFile && <button type="button" className="remove-file" onClick={() => setFile(null)}><X size={14} /> Remove file</button>}<label className="field-label comment-label">Comments <span>Optional</span></label><textarea rows="3" placeholder="Add a note for your instructor..." value={comment} onChange={(event) => setComment(event.target.value)} /><Button className="submit-assignment" icon={Upload}>Submit assignment</Button><div className="secure-note"><LockKeyhole size={13} /> Your work is securely stored in this demo session.</div></form></div></>;
}

function Assessments({ onStart, history }) {
  const [showHistory, setShowHistory] = useState(false);
  return (
    <>
      <PageHeader eyebrow={showHistory ? 'YOUR LEARNING RECORD' : 'CHECK YOUR KNOWLEDGE'} title={showHistory ? 'Assessment history' : 'Assessments'} description="Measure your progress and put your new skills into practice." action={<Button variant="secondary" icon={Clock3} onClick={() => setShowHistory((current) => !current)}>{showHistory ? 'Available assessments' : 'Assessment history'}</Button>} />
      {showHistory ? (
        <div className="panel assessment-list-panel">
          <div className="panel-heading"><div><div className="eyebrow">COMPLETED ATTEMPTS</div><h2>Your assessment history</h2></div><span className="status-pill status-completed"><i />{history.filter((attempt) => attempt.score >= 70).length} passed</span></div>
          {history.length ? history.map((attempt, index) => {
            const passed = attempt.score >= 70;
            return <div className="assessment-row" key={attempt.id}><div className="assessment-badge"><CheckCircle2 size={21} /></div><div className="assessment-info"><h3>Azure Fundamentals · Knowledge check</h3><p>Completed {new Date(attempt.completedAt).toLocaleString()} <span>·</span> Attempt {history.length - index}</p><div className="assessment-chips"><span><Award size={13} /> {attempt.score}% score</span><span>{passed ? <CheckCircle2 size={13} /> : <Clock3 size={13} />} {passed ? 'Passed' : 'Review recommended'}</span></div></div><span className={`status-pill status-${passed ? 'completed' : 'progress'}`}><i />{passed ? 'Passed' : 'Not passed'}</span></div>;
          }) : <div className="empty-state"><CircleHelp size={27} /><h3>No completed assessments yet</h3><p>Your submitted attempts will appear here.</p></div>}
        </div>
      ) : (
        <>
          <div className="assessment-banner"><div className="banner-spark"><Zap size={24} /></div><div><span className="eyebrow">UP NEXT · AZURE FUNDAMENTALS</span><h2>Ready to test what you know?</h2><p>Your Azure Fundamentals knowledge check is ready. You can save and continue at any time.</p><div className="assessment-meta"><span><CircleHelp size={15} /> 3 questions</span><span><Clock3 size={15} /> 15 minutes</span><span><CheckCircle2 size={15} /> 70% to pass</span></div></div><Button onClick={onStart}>Start assessment <ArrowRight size={16} /></Button></div>
          <div className="panel assessment-list-panel">
            <div className="panel-heading"><div><div className="eyebrow">YOUR ASSESSMENTS</div><h2>Available assessments</h2></div><span className="tag">1 available</span></div>
            <div className="assessment-row"><div className="assessment-badge"><CircleHelp size={21} /></div><div className="assessment-info"><h3>Azure Fundamentals · Knowledge check</h3><p>Azure Fundamentals <span>·</span> Module 2 <span>·</span> Objective assessment</p><div className="assessment-chips"><span><Clock3 size={13} /> 15 min</span><span><CircleHelp size={13} /> 3 questions</span><span><Award size={13} /> 70% to pass</span></div></div><div className="assessment-row-status"><span className="status-pill status-notstarted"><i />Not started</span><Button variant="secondary" onClick={onStart}>Begin <ArrowRight size={14} /></Button></div></div>
            <div className="assessment-row assessment-locked"><div className="assessment-badge grey"><LockKeyhole size={20} /></div><div className="assessment-info"><h3>Azure Administrator · Module assessment</h3><p>Azure Administrator <span>·</span> Module 1 <span>·</span> Objective assessment</p><div className="assessment-chips"><span><Clock3 size={13} /> 20 min</span><span><CircleHelp size={13} /> 10 questions</span></div></div><span className="locked-text"><LockKeyhole size={14} /> Complete module first</span></div>
          </div>
          <div className="assessment-tip"><CircleHelp size={17} /><span><b>Before you begin</b> Find a quiet space and make sure you have about 15 minutes. Your assessment is not timed in this demo.</span></div>
        </>
      )}
    </>
  );
}
function Quiz({ answers, setAnswers, onSubmit, onSave }) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((remaining) => {
        if (remaining <= 1) {
          window.clearInterval(timer);
          onSubmit();
          return 0;
        }
        return remaining - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const question = quizQuestions[questionIndex];
  const toggleAnswer = (optionIndex) => setAnswers((current) => {
    if (question.type === 'multi') { const selected = current[questionIndex] || []; return { ...current, [questionIndex]: selected.includes(optionIndex) ? selected.filter((item) => item !== optionIndex) : [...selected, optionIndex] }; }
    return { ...current, [questionIndex]: optionIndex };
  });
  const selected = answers[questionIndex];
  return <><div className="quiz-top"><button className="back-link" onClick={() => window.confirm('Leave this assessment? Your answers are saved in this demo.') && onSave()}><ArrowLeft size={15} /> Assessments</button><div className="quiz-title"><span>AZURE FUNDAMENTALS</span><b>Knowledge check</b></div><button className="button button-secondary" onClick={onSave}>Save & exit</button></div><div className="quiz-layout"><section className="panel quiz-main"><div className="quiz-progress-info"><span>QUESTION {fmt(questionIndex + 1)} <i>OF</i> {fmt(quizQuestions.length)}</span><span><Clock3 size={15} /> {fmt(Math.floor(secondsLeft / 60))}:{fmt(secondsLeft % 60)}</span></div><ProgressBar value={((questionIndex + 1) / quizQuestions.length) * 100} /><div className="question-type">{question.type === 'multi' ? 'MULTIPLE SELECT' : question.type === 'truefalse' ? 'TRUE OR FALSE' : 'MULTIPLE CHOICE'}{question.type === 'multi' && <span> · Select all that apply</span>}</div><h1>{question.question}</h1><div className="answer-options">{question.options.map((option, index) => { const active = question.type === 'multi' ? (selected || []).includes(index) : selected === index; return <button className={`answer-option ${active ? 'answer-selected' : ''}`} key={option} onClick={() => toggleAnswer(index)}><span className={`answer-mark ${question.type === 'multi' ? 'checkbox-mark' : ''}`}>{active && <Check size={14} />}</span><span>{option}</span><kbd>{String.fromCharCode(65 + index)}</kbd></button>; })}</div><div className="quiz-footer"><Button variant="ghost" onClick={() => setQuestionIndex(Math.max(0, questionIndex - 1))} disabled={questionIndex === 0}><ChevronLeft size={16} /> Previous</Button><span>{Object.keys(answers).length} of {quizQuestions.length} answered</span>{questionIndex < quizQuestions.length - 1 ? <Button onClick={() => setQuestionIndex(questionIndex + 1)}>Next question <ChevronRight size={16} /></Button> : <Button onClick={onSubmit}>Submit assessment <Check size={15} /></Button>}</div></section><aside className="panel quiz-sidebar"><div className="eyebrow">QUESTION NAVIGATION</div><h3>Your questions</h3><div className="question-nav">{quizQuestions.map((item, index) => <button key={item.question} className={`${questionIndex === index ? 'current' : ''} ${answers[index] !== undefined ? 'answered' : ''}`} onClick={() => setQuestionIndex(index)}>{fmt(index + 1)}{answers[index] !== undefined && <Check size={13} />}</button>)}</div><div className="quiz-side-divider" /><div className="quiz-help"><CircleHelp size={17} /><span>Take your time. You can review your answers before submitting.</span></div><Button variant="secondary" className="quiz-save" onClick={onSave}>Save progress</Button></aside></div></>;
}
function Results({ score, answers, completedAt, onRetry }) {
  const passed = score / quizQuestions.length * 100 >= 70;
  return <><PageHeader eyebrow="ASSESSMENT COMPLETE" title="Your results" description="Azure Fundamentals · Knowledge check" /><div className="result-layout"><div className={`result-card ${passed ? 'passed' : 'failed'}`}><div className="result-icon">{passed ? <CheckCircle2 size={28} /> : <Activity size={28} />}</div><div className="eyebrow">{passed ? 'NICE WORK' : 'KEEP PRACTICING'}</div><h2>{passed ? 'You passed!' : 'Not quite there yet'}</h2><p>{passed ? 'You’ve demonstrated a solid understanding of Azure fundamentals.' : 'Review your course material and try again when you’re ready.'}</p><div className="result-score"><strong>{Math.round(score / quizQuestions.length * 100)}<small>%</small></strong><span>YOUR SCORE</span></div><div className="result-threshold"><span>Passing score</span><b>70%</b></div><ProgressBar value={score / quizQuestions.length * 100} color={passed ? 'green' : 'orange'} /><div className="result-date"><CalendarDays size={14} /> Completed {completedAt ? new Date(completedAt).toLocaleString() : 'just now'}</div><Button onClick={onRetry}>{passed ? 'Back to assessments' : 'Try again'} <ArrowRight size={15} /></Button></div><div className="panel result-breakdown"><div className="eyebrow">PERFORMANCE BREAKDOWN</div><h2>Question summary</h2>{quizQuestions.map((question, index) => { const selected = answers[index]; const isCorrect = question.type === 'multi' ? JSON.stringify([...(selected || [])].sort()) === JSON.stringify([...question.answer].sort()) : selected === question.answer; return <div className="result-question" key={question.question}><span className={`answer-result-icon ${isCorrect ? 'correct' : 'incorrect'}`}>{isCorrect ? <Check size={15} /> : <X size={15} />}</span><div><b>Question {index + 1}</b><p>{question.question}</p></div><span className={isCorrect ? 'result-correct-label' : 'result-wrong-label'}>{isCorrect ? 'Correct' : 'Review'}</span></div>; })}<div className="result-review-note"><Sparkles size={16} /> Keep learning — each attempt is a chance to grow.</div></div></div></>;
}

function Certifications({ courses: courseList, displayName, onDownload, onCourse }) {
  const inProgress = courseList.filter((course) => course.enrolled && course.progress > 0 && course.progress < 100);
  return (
    <>
      <PageHeader eyebrow="CELEBRATE YOUR PROGRESS" title="My certifications" description="Your achievements and the credentials you're working toward." action={<Button variant="secondary" icon={ShieldCheck} onClick={() => window.alert('Verification is simulated for demo certificates.')}>Verify a certificate</Button>} />
      <div className="cert-summary"><div><Award size={20} /><span><b>1</b> certification earned</span></div><div><Activity size={20} /><span><b>{inProgress.length}</b> in progress</span></div><div><Clock3 size={20} /><span><b>1</b> pending</span></div><div className="cert-summary-note"><ShieldCheck size={18} /><span>Demo certificates are samples, not official Microsoft credentials.</span></div></div>
      <div className="cert-section-head"><div><div className="eyebrow">YOUR ACHIEVEMENTS</div><h2>Earned certifications <span>1</span></h2></div></div>
      <div className="earned-cert-card">
        <div className="earned-cert-art">
          <div className="cert-rosette"><Award size={25} /></div>
          <div className="certificate-preview-copy"><span>LEARNING HUB</span><small>SAMPLE CERTIFICATE</small><b>{displayName}</b><p>Azure AI Fundamentals</p><i>November 18, 2026</i></div>
          <div className="qr-placeholder">QR</div>
        </div>
        <div className="earned-cert-copy">
          <span className="cert-earned-label"><CheckCircle2 size={14} /> VERIFIED · DEMO</span>
          <h3>Azure AI Fundamentals</h3>
          <p>Successfully completed the learning path and assessment.</p>
          <div className="cert-fields"><span>COMPLETION DATE<b>November 18, 2026</b></span><span>CERTIFICATE ID<b>MLH-2026-AI900-0482</b></span><span>AUTHORIZED ISSUER<b>Learning Hub Program Director</b></span></div>
          <div className="cert-actions"><Button icon={Download} onClick={() => onDownload('Azure AI Fundamentals')}>Download certificate PDF</Button><button className="link-button" onClick={() => window.alert('QR verification is a placeholder for this sample certificate.')}>Verification details <ArrowRight size={14} /></button></div>
        </div>
      </div>
      <div className="cert-section-head"><div><div className="eyebrow">NEXT MILESTONES</div><h2>Certifications in progress <span>{inProgress.length}</span></h2></div><button className="link-button" onClick={() => onCourse('az900')}>Explore certification paths <ArrowRight size={14} /></button></div>
      <div className="cert-progress-grid">{inProgress.map((course) => <div className="panel cert-progress-card" key={course.id}><div className="cert-progress-icon"><Award size={20} /></div><span className="tag">{course.code}</span><h3>{course.title}</h3><p>Complete the learning path and pass your assessment to earn your certificate.</p><div className="cert-progress-line"><ProgressBar value={course.progress} /><b>{course.progress}%</b></div><button className="link-button" onClick={() => onCourse(course.id)}>Continue learning <ArrowRight size={14} /></button></div>)}</div>
      <div className="pending-cert"><div className="pending-cert-icon"><LockKeyhole size={19} /></div><div><b>Azure Administrator Associate</b><span>Complete Azure Administrator and pass the AZ-104 assessment.</span></div><span className="status-pill status-notstarted"><i />Not started</span></div>
    </>
  );
}

function Notifications({ readIds, filter, setFilter, onReadAll, onRead, onSettings }) {
  const visible = notifications.filter((item) => filter === 'All' || (filter === 'Unread'
    ? item.unread && !readIds.includes(item.title)
    : !item.unread || readIds.includes(item.title)));
  const icons = { CalendarDays, FileCheck2, Award, BookOpen };
  const unreadCount = notifications.filter((item) => item.unread && !readIds.includes(item.title)).length;
  return <>
    <PageHeader eyebrow="STAY IN THE LOOP" title="Notifications" description="The latest updates on your learning, submissions, and upcoming deadlines." action={<Button variant="secondary" onClick={onReadAll} disabled={!unreadCount}>Mark all as read <Check size={15} /></Button>} />
    <div className="notification-toolbar"><div className="tabs">{['All', 'Unread', 'Read'].map((tab) => <button key={tab} className={filter === tab ? 'selected' : ''} onClick={() => setFilter(tab)}>{tab}<span>{tab === 'All' ? notifications.length : tab === 'Unread' ? unreadCount : notifications.length - unreadCount}</span></button>)}</div><button className="link-button" onClick={onSettings}><Settings size={14} /> Notification settings</button></div>
    <div className="notification-list">{visible.map((item, index) => {
      const Icon = icons[item.icon] || Bell;
      const isRead = readIds.includes(item.title) || !item.unread;
      return <article className={`notification-card ${!isRead ? 'unread' : ''}`} key={item.title}>
        <div className={`notification-icon notification-${notifications.indexOf(item)}`}><Icon size={19} /></div>
        <div className="notification-copy"><div><b>{item.title}</b>{!isRead && <i className="unread-dot" />}</div><p>{item.text}</p><small>{colleaguesById[item.colleagueId].displayName} · {colleaguesById[item.colleagueId].email}</small><span>{item.time}</span></div>
        {!isRead && <button className="notification-read-button" onClick={() => onRead(item.title)}>Mark as read</button>}
      </article>;
    })}</div>
    {visible.length === 0 && <div className="empty-state"><Bell size={27} /><h3>No {filter.toLowerCase()} notifications</h3><p>You're all caught up for now.</p></div>}
    {filter !== 'Unread' && unreadCount === 0 && <div className="notifications-end"><CheckCircle2 size={17} /> You're all caught up!</div>}
  </>;
}

function ProfilePage({ profile, account, role, isDemoSession, isGuestDemo, onSave }) {
  const [draft, setDraft] = useState(profile);
  useEffect(() => setDraft(profile), [profile]);
  const update = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  const isReadOnly = isDemoSession || isGuestDemo;
  return <>
    <PageHeader eyebrow="YOUR ACCOUNT" title="My Profile" description="Keep your learning profile up to date." action={!isReadOnly && <Button icon={Check} onClick={() => onSave(draft)}>Save changes</Button>} />
    <form className="account-page-grid" onSubmit={(event) => { event.preventDefault(); if (!isReadOnly) onSave(draft); }}>
      <section className="panel profile-summary-panel"><div className="profile-large-avatar">{draft.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</div><h2>{draft.displayName}</h2><p>{draft.designation}</p><span className="account-role-chip"><GraduationCap size={14} /> {role}</span><div className="profile-identity-detail"><span>ACCOUNT TYPE</span><b>{isGuestDemo ? 'Guest preview' : isDemoSession ? 'Demo account' : 'Organizational account'}</b></div><div className="profile-identity-detail"><span>EMAIL</span><b>{account?.email}</b></div></section>
      <section className="panel profile-form-panel"><div className="eyebrow">PERSONAL INFORMATION</div><h2>Profile details</h2><p className="form-description">{isGuestDemo ? 'This colleague identity is display-only guest demo data.' : isDemoSession ? 'Profile changes are not persisted for demo accounts.' : 'Your email and identity are managed by your sign-in provider.'}</p>
        <div className="form-grid">
          <label className="field-label">Display name<input value={draft.displayName} onChange={(event) => update('displayName', event.target.value)} required maxLength={80} readOnly={isReadOnly} /></label>
          <label className="field-label">Email address<input value={account?.email || ''} readOnly disabled /></label>
          <label className="field-label">Job title<input value={draft.designation} onChange={(event) => update('designation', event.target.value)} maxLength={100} readOnly={isReadOnly} /></label>
          <label className="field-label">Department<input value={draft.department} onChange={(event) => update('department', event.target.value)} maxLength={80} readOnly={isReadOnly} /></label>
          <label className="field-label">Phone number<input type="tel" value={draft.phone} onChange={(event) => update('phone', event.target.value)} maxLength={30} readOnly={isReadOnly} /></label>
          <label className="field-label">Employee ID<input value={draft.employeeId} readOnly disabled /></label>
          <label className="field-label">Manager<input value={draft.manager} readOnly disabled /></label>
        </div>
        {!isReadOnly && <div className="profile-save-row"><span><ShieldCheck size={15} /> Profile changes are saved by your organization’s Learning Hub API.</span><Button type="submit" icon={Check}>Save profile</Button></div>}
      </section>
    </form>
  </>;
}

function AccountSettings({ account, role, isDemoSession, isGuestDemo, onSignOut }) {
  const isLocalPreview = isGuestDemo || isDemoSession;
  return <>
    <PageHeader eyebrow="SECURITY & ACCOUNT" title="Account Settings" description="Review your sign-in method and account details." />
    <div className="settings-grid">
      <section className="panel settings-panel"><div className="settings-panel-icon"><UserCog size={20} /></div><div className="eyebrow">SIGN-IN IDENTITY</div><h2>Account information</h2><p>{isGuestDemo ? 'Guest Preview displays a colleague identity locally; no account or API session is created.' : isDemoSession ? 'Demo credentials are verified by the Learning Hub API. Application role is assigned and enforced by the server.' : 'Identity credentials are controlled by Microsoft Entra ID. Application access and role are provided by the Learning Hub API.'}</p><div className="setting-detail-row"><span>Email address</span><b>{account?.email}</b></div><div className="setting-detail-row"><span>Provider</span><b>{isGuestDemo ? 'Guest Preview (local only)' : isDemoSession ? 'Learning Hub Demo Authentication' : 'Microsoft Entra ID'}</b></div><div className="setting-detail-row"><span>Application role</span><b>{role}</b></div><div className="integration-note"><ShieldCheck size={16} /> {isGuestDemo ? 'Role previews do not change backend authorization.' : 'The API must validate every access token and enforce the role returned for this account.'}</div><Button variant="secondary" icon={isGuestDemo ? UserCog : LogOut} onClick={onSignOut}>{isGuestDemo ? 'Sign in with an account' : 'Sign out'}</Button></section>
      <section className="panel settings-panel"><div className="settings-panel-icon"><LockKeyhole size={20} /></div><div className="eyebrow">PASSWORD & SECURITY</div><h2>{isGuestDemo ? 'Guest preview' : isDemoSession ? 'Temporary demo security' : 'Organization-managed security'}</h2><p>{isGuestDemo ? 'No credentials or session cookie are used for Guest Preview.' : isDemoSession ? 'Demo passwords are stored as bcrypt hashes and checked by the backend.' : 'Your organization handles password, MFA, conditional access, and recovery policies.'}</p><div className="security-status"><CheckCircle2 size={17} /><span><b>{isLocalPreview ? (isGuestDemo ? 'No authenticated session' : 'Signed session cookie') : 'Microsoft Entra ID'}</b><small>{isGuestDemo ? 'Guest mode does not contact the authentication API.' : isDemoSession ? 'The API issues an HTTP-only signed cookie that expires after one hour.' : 'Credentials are entered only on Microsoft sign-in pages.'}</small></span></div><div className="integration-note"><SlidersHorizontal size={16} /> {isGuestDemo ? 'Sign in only when you want to use an authenticated account.' : isDemoSession ? 'Demo sign-out clears the server session cookie.' : 'Session tokens use the MSAL session storage cache and are not written to localStorage.'}</div></section>
    </div>
  </>;
}

function NotificationSettings({ preferences, onChange }) {
  const switches = [
    ['emailDeadlines', 'Assignment and assessment reminders', 'Get email reminders before due dates.'],
    ['emailGrades', 'Grading and assessment results', 'Know when a score or review is available.'],
    ['emailCourseUpdates', 'Course and instructor updates', 'Receive learning material and course announcements.'],
    ['productUpdates', 'Learning Hub product updates', 'Receive occasional feature and service announcements.'],
    ['compactMode', 'Compact interface', 'Use tighter spacing for lists and course cards.'],
  ];
  return <>
    <PageHeader eyebrow="PREFERENCES" title="Notification Preferences" description="Choose which learning updates you want to receive." />
    <div className="settings-grid"><section className="panel preferences-panel"><div className="eyebrow">MESSAGES & DISPLAY</div><h2>Your preferences</h2><p className="form-description">Preferences are saved in this browser for this account.</p>
      {switches.map(([key, title, description]) => <label className="preference-row" key={key}><span><b>{title}</b><small>{description}</small></span><input type="checkbox" role="switch" checked={Boolean(preferences[key])} onChange={(event) => onChange(key, event.target.checked)} /></label>)}
      <label className="field-label language-setting">Language and region<select value={preferences.language} onChange={(event) => onChange('language', event.target.value)}><option>English (United States)</option><option>English (United Kingdom)</option><option>French (France)</option><option>Spanish (Spain)</option></select></label>
    </section><section className="panel settings-panel"><div className="settings-panel-icon"><Globe2 size={20} /></div><div className="eyebrow">DELIVERY INFORMATION</div><h2>About notifications</h2><p>This prototype does not send emails or push notifications. The preferences are saved locally to demonstrate the settings experience.</p><div className="integration-note"><Mail size={16} /> Connect notification delivery to a trusted backend before enabling real reminders.</div></section></div>
  </>;
}

function HelpPage() {
  return <>
    <PageHeader eyebrow="SUPPORT" title="Help and Support" description="Find answers about sign-in and the learning portal prototype." />
    <div className="settings-grid"><section className="panel help-content-panel"><div className="eyebrow">FREQUENTLY ASKED QUESTIONS</div><h2>How can we help?</h2>
      <details><summary>How do I save my learning progress?</summary><p>Course enrollment, completed lessons, assignment metadata, assessment drafts, and preferences are stored in this browser for the demo.</p></details>
      <details><summary>Are uploaded assignment files stored?</summary><p>No. File contents stay in the current browser session. Only the filename and submission status are recorded in local demo state.</p></details>
      <details><summary>Are the certificates official?</summary><p>No. Certificates in this prototype are sample demonstrations and are not Microsoft credentials.</p></details>
      <details><summary>Who can access administrator tools?</summary><p>The Learning Hub API assigns the application role returned after sign-in. The API must enforce authorization for every request; administrator screens in this prototype are not connected to user-management services.</p></details>
      </section><section className="panel settings-panel"><div className="settings-panel-icon"><LifeBuoy size={20} /></div><div className="eyebrow">CONTACT SUPPORT</div><h2>Need more help?</h2><p>Contact your learning program administrator for account or course questions.</p><div className="integration-note"><CircleHelp size={16} /> Organization support contact is pending configuration.</div></section></div>
  </>;
}

function AboutPage() {
  return <>
    <PageHeader eyebrow="ABOUT THIS EXPERIENCE" title="SKILLVERSE" description="An organizational learning portal." />
    <section className="panel about-panel"><div className="about-brand-mark"><Sparkles size={24} /></div><div><div className="eyebrow">ORGANIZATIONAL ACCESS</div><h2>SKILLVERSE</h2><p>Sign-in and application access use Microsoft Entra ID and an authorized Learning Hub API.</p><div className="integration-note"><ShieldCheck size={16} /> This site is not an official Microsoft product. Microsoft names describe sample learning content; no Microsoft logo or endorsement is implied.</div><div className="about-tags"><span>React</span><span>Vite</span><span>Microsoft Entra ID</span><span>Learning Hub API</span></div></div></section>
  </>;
}

function AccessDenied({ onBack }) {
  return <section className="panel access-denied-panel"><div className="settings-panel-icon"><LockKeyhole size={21} /></div><div className="eyebrow">ACCESS UNAVAILABLE</div><h2>This workspace is not available for your account</h2><p>Your application role does not grant access to this area. Contact your administrator if you believe you need access.</p><Button onClick={onBack}>Return to dashboard <ArrowRight size={15} /></Button></section>;
}

function Instructor({ alert }) {
  const [tab, setTab] = useState('Overview');
  const reviewAssignments = initialAssignments.filter((item) => item.status === 'Submitted' || item.status === 'In Progress' || item.status === 'Under Review').slice(0, 3);
  return <><PageHeader eyebrow="TEACHING WORKSPACE" title="Instructor dashboard" description="Manage your courses, support learners, and review submissions." action={<Button icon={Plus} onClick={() => alert('Course creation is unavailable until the instructor API is configured.')}>Create a course</Button>} /><div className="role-banner"><BriefcaseBusiness size={17} /><span><b>Instructor tools are not connected to the Learning Hub API.</b> Dashboard metrics and course/submission records shown below are sample content only.</span></div><div className="stats-grid"><StatCard icon={BookOpen} label="Active courses" value="6" trend="1" /><StatCard icon={Users} label="Enrolled learners" value="248" trend="18%" color="purple" /><StatCard icon={FileCheck2} label="To review" value="12" color="orange" footnote="Across 3 courses" /><StatCard icon={Activity} label="Avg. completion" value="76%" color="green" trend="4%" /></div><div className="tabs instructor-tabs">{['Overview', 'My courses', 'Submissions'].map((item) => <button key={item} className={tab === item ? 'selected' : ''} onClick={() => setTab(item)}>{item}{item === 'Submissions' && <span className="tab-count">12</span>}</button>)}</div>{tab === 'Overview' ? <div className="instructor-grid"><div className="panel"><div className="panel-heading"><div><div className="eyebrow">SAMPLE LEARNER ACTIVITY</div><h2>Course engagement</h2></div><select className="select-simple"><option>Last 30 days</option><option>Last 7 days</option></select></div><EngagementChart /></div><div className="panel review-panel"><div className="panel-heading"><div><div className="eyebrow">SAMPLE SUBMISSIONS</div><h2>Submissions to review</h2></div><span className="count-badge">{reviewAssignments.length}</span></div>{reviewAssignments.map((item) => { const learner = colleaguesById[item.studentId]; return <div className="review-row" key={item.id}><div className="review-avatar">{learner.displayName.split(' ').map((part) => part[0]).join('').toUpperCase()}</div><div><b>{item.title}</b><span>{learner.displayName} · {learner.email} · {item.course}</span></div><button className="link-button" onClick={() => alert('Submission review requires an instructor API that is not configured.')}>Review <ArrowRight size={13} /></button></div>; })}</div></div> : <div className="panel instructor-table">{tab === 'Submissions' ? <Assignments assignments={initialAssignments.filter((item) => item.status === 'Submitted' || item.status === 'In Progress')} onOpen={() => alert('Submission grading requires an instructor API that is not configured.')} /> : <div className="catalog-grid">{courses.slice(0, 3).map((course) => <CourseCard key={course.id} course={course} onCourse={() => alert('Course management requires an instructor API that is not configured.')} alert={alert} />)}</div>}</div>}</>;
}

function EngagementChart() {
  const heights = [35, 54, 41, 69, 50, 78, 57, 86, 62, 92, 70, 81];
  return <div className="engagement-chart"><div className="chart-y-labels"><span>300</span><span>200</span><span>100</span><span>0</span></div><div className="chart-bars">{heights.map((height, index) => <div className="chart-column" key={index}><span style={{ height: `${height}%` }} /><small>{['W1', 'W2', 'W3', 'W4'][index % 4]}</small></div>)}</div></div>;
}
function Admin({ onNavigate }) {
  return <>
    <PageHeader eyebrow="ORGANIZATION OVERVIEW" title="Admin dashboard" description="A summary of learning across your organization." action={<Button variant="secondary" icon={Download} onClick={() => onNavigate('reports')}>Open reports</Button>} />
    <div className="role-banner admin-banner"><ShieldCheck size={17} /><span><b>Administrator tools are not connected to the Learning Hub API.</b> Dashboard metrics below are sample content only.</span></div>
    <div className="stats-grid admin-stats"><StatCard icon={Users} label="Registered learners" value="2,486" trend="12%" /><StatCard icon={Activity} label="Active this month" value="1,842" trend="8%" color="green" /><StatCard icon={BookOpen} label="Available courses" value="34" trend="4" color="purple" /><StatCard icon={Award} label="Certifications issued" value="628" trend="16%" color="orange" /></div>
    <div className="admin-grid">
      <section className="panel admin-chart-panel"><div className="panel-heading"><div><div className="eyebrow">SAMPLE LEARNING ENGAGEMENT</div><h2>Organization activity</h2></div><select className="select-simple"><option>Last 30 days</option><option>Last 7 days</option><option>Last 90 days</option></select></div><EngagementChart /></section>
      <section className="panel completion-panel"><div className="panel-heading"><div><div className="eyebrow">SAMPLE LEARNING HEALTH</div><h2>Course completion</h2></div><button className="icon-btn" aria-label="Course completion details" onClick={() => onNavigate('reports')}><MoreHorizontal size={18} /></button></div><div className="completion-big"><b>74<span>%</span></b><small>Average completion rate</small></div><div className="completion-breakdown"><span><i className="legend-green" /> Completed <b>1,298</b></span><span><i className="legend-blue" /> In progress <b>906</b></span><span><i className="legend-grey" /> Not started <b>282</b></span></div></section>
    </div>
    <div className="admin-bottom-grid">
      <section className="panel"><div className="panel-heading"><div><div className="eyebrow">NEEDS ATTENTION · SAMPLE METRICS</div><h2>Operational overview</h2></div></div><div className="admin-action-row"><FileCheck2 size={18} /><span><b>Pending assignments</b><small>Requires instructor review</small></span><strong>42</strong><button className="link-button" onClick={() => onNavigate('reports')}>View report</button></div><div className="admin-action-row"><CircleHelp size={18} /><span><b>Assessment pass rate</b><small>Across active assessments</small></span><strong>86%</strong><button className="link-button" onClick={() => onNavigate('reports')}>View <ArrowRight size={13} /></button></div></section>
      <section className="panel admin-quick-actions"><div className="eyebrow">QUICK ACTIONS</div><h2>Manage your hub</h2><button onClick={() => onNavigate('users')}><Users size={17} /><span><b>Manage users</b><small>Roles and access</small></span><ArrowRight size={15} /></button><button onClick={() => onNavigate('catalog')}><BookOpen size={17} /><span><b>Manage courses</b><small>Catalog and content</small></span><ArrowRight size={15} /></button><button onClick={() => onNavigate('reports')}><BarChart3 size={17} /><span><b>View reports</b><small>Engagement analytics</small></span><ArrowRight size={15} /></button></section>
    </div>
  </>;
}
function BackgroundJobs({ alert }) {
  const [runningJob, setRunningJob] = useState('');
  const jobs = [
    { title: 'Assignment grading', detail: '12 submissions queued', icon: FileCheck2, frequency: 'On submission', status: 'Queue active' },
    { title: 'Certificate generation', detail: '4 certificates pending', icon: Award, frequency: 'On completion', status: 'Queue active' },
    { title: 'Deadline reminders', detail: '28 reminders scheduled', icon: Bell, frequency: 'Daily · 9:00 AM', status: 'Scheduled' },
    { title: 'Learning reports', detail: 'Next report in 2 hours', icon: BarChart3, frequency: 'Every 6 hours', status: 'Scheduled' },
  ];
  return <section className="panel jobs-panel"><div className="panel-heading"><div><div className="eyebrow">AUTOMATION & OPERATIONS</div><h2>Background job queue</h2><p>Demo orchestration for grading, certificate generation, reminders, and reporting.</p></div><span className="job-health"><i /> All systems operational</span></div><div className="job-grid">{jobs.map((job) => { const Icon = job.icon; const isRunning = runningJob === job.title; return <article className="job-card" key={job.title}><div className="job-card-top"><div className="job-icon"><Icon size={17} /></div><span className={`job-status ${isRunning ? 'job-running' : ''}`}><i />{isRunning ? 'Running' : job.status}</span></div><h3>{job.title}</h3><p>{job.detail}</p><div className="job-card-bottom"><span>{job.frequency}</span><button disabled={isRunning} onClick={() => { setRunningJob(job.title); alert(`${job.title} started in demo mode.`); window.setTimeout(() => setRunningJob(''), 1600); }}>{isRunning ? 'Running…' : 'Run now'} <ArrowRight size={13} /></button></div></article>; })}</div></section>;
}
function UsersPage({ isGuestDemo }) {
  const [users, setUsers] = useState(() => isGuestDemo ? demoUsers : []);
  const [loading, setLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [edits, setEdits] = useState({});
  const loadUsers = async () => {
    setLoading(true);
    setError('');
    setNotice('');
    if (isGuestDemo) {
      const sampleUsers = demoUsers.map((user) => ({ ...user }));
      setUsers(sampleUsers);
      setEdits(Object.fromEntries(sampleUsers.map((user) => [user.userId, {
        role: user.role,
        status: user.status,
      }])));
      setLoading(false);
      return;
    }
    try {
      const currentUsers = await getManagedUsers();
      setUsers(currentUsers);
      setEdits(Object.fromEntries(currentUsers.map((user) => [user.userId, {
        role: user.role || '',
        status: user.status,
      }])));
    } catch (loadError) {
      console.error('Unable to load managed users.', loadError);
      setError(authErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { loadUsers(); }, [isGuestDemo]);
  const saveUser = async (user) => {
    const change = edits[user.userId];
    if (!change?.role) {
      setError(`Choose an application role for ${user.displayName} before approving access.`);
      return;
    }
    if (change.status === 'Pending') {
      setError('Pending accounts must be approved or disabled; they cannot remain pending after saving.');
      return;
    }
    setSavingUserId(user.userId);
    setError('');
    setNotice('');
    if (isGuestDemo) {
      setUsers((current) => current.map((item) => item.userId === user.userId
        ? { ...item, role: change.role, status: change.status }
        : item));
      setNotice('Sample access changes are saved in this local guest preview only.');
      setSavingUserId('');
      return;
    }
    try {
      const updated = await updateManagedUser(user.userId, change);
      setUsers((current) => current.map((item) => item.userId === updated.userId ? updated : item));
    } catch (saveError) {
      console.error('Unable to update a managed user.', saveError);
      setError(authErrorMessage(saveError));
    } finally {
      setSavingUserId('');
    }
  };
  return <>
    <PageHeader eyebrow="PEOPLE & ACCESS" title="User management" description={isGuestDemo ? 'Explore the approved colleague directory and locally simulated role changes.' : 'Review access requests and manage application roles.'} action={<Button variant="secondary" icon={Activity} onClick={loadUsers} disabled={loading}>Refresh users</Button>} />
    {error && <div className="login-error" role="alert">{error}</div>}
    {notice && <div className="login-success" role="status">{notice}</div>}
    <section className="panel users-panel">
      <div className="panel-heading"><div><div className="eyebrow">{isGuestDemo ? 'APPROVED COLLEAGUE DIRECTORY · LOCAL ONLY' : 'DIRECTORY · SERVER MANAGED'}</div><h2>People <span className="count-badge">{users.length}</span></h2></div></div>
      {loading ? <div className="auth-loading" role="status"><span className="login-spinner" /> Loading users…</div>
        : error && users.length === 0 ? <div className="empty-state"><h3>User directory unavailable</h3><p>Verify administrator access and API configuration, then retry.</p></div>
          : users.length === 0 ? <div className="empty-state"><h3>No user accounts found</h3><p>Users appear here after they sign in and request Learning Hub access.</p></div>
            : <div className="table-wrap"><table className="data-table">
              <thead><tr><th>USER</th><th>ROLE</th><th>STATUS</th><th>ACCESS</th></tr></thead>
              <tbody>{users.map((user) => {
                const change = edits[user.userId] || { role: user.role || '', status: user.status };
                const initials = user.displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
                return <tr key={user.userId}>
                  <td><div className="user-cell"><div className="review-avatar">{initials}</div><span><b>{user.displayName}</b><small>{user.email}</small></span></div></td>
                  <td><select className="role-select" value={change.role} onChange={(event) => setEdits((current) => ({ ...current, [user.userId]: { ...change, role: event.target.value } }))} aria-label={`Role for ${user.displayName}`}>
                    <option value="">Choose role</option><option>Student</option><option>Instructor</option><option>Administrator</option>
                  </select></td>
                  <td><select className="select-simple" value={change.status} onChange={(event) => setEdits((current) => ({ ...current, [user.userId]: { ...change, status: event.target.value } }))} aria-label={`Status for ${user.displayName}`}>
                    <option>Pending</option><option>Active</option><option>Disabled</option>
                  </select></td>
                  <td><Button variant="secondary" disabled={savingUserId === user.userId || change.status === 'Pending'} onClick={() => saveUser(user)}>
                    {savingUserId === user.userId ? 'Saving…' : user.status === 'Pending' && change.status === 'Active' ? 'Approve' : 'Save access'}
                  </Button></td>
                </tr>;
              })}</tbody>
            </table></div>}
    </section>
  </>;
}
function Reports({ date, setDate }) {
  const [reportTab, setReportTab] = useState('Engagement');
  return <><PageHeader eyebrow="INSIGHTS & ANALYTICS" title="Reports & analytics" description="Understand learning engagement and make data-informed decisions." action={<><select className="select-simple report-date" value={date} onChange={(event) => setDate(event.target.value)}><option>Last 30 days</option><option>Last 7 days</option><option>Last 90 days</option><option>This year</option></select><Button variant="secondary" icon={Download} onClick={() => window.alert('Report export is simulated in this demo.')}>Export report</Button></>} /><div className="stats-grid report-stats"><StatCard icon={Users} label="Active learners" value="1,842" trend="8%" /><StatCard icon={CheckCircle2} label="Completion rate" value="74%" trend="6%" color="green" /><StatCard icon={CircleHelp} label="Assessment pass rate" value="86%" trend="3%" color="purple" /><StatCard icon={Award} label="Certifications issued" value="128" trend="16%" color="orange" /></div><div className="tabs report-tabs">{['Engagement', 'Course performance', 'Assessments', 'Certifications'].map((tab) => <button key={tab} className={reportTab === tab ? 'selected' : ''} onClick={() => setReportTab(tab)}>{tab}</button>)}</div><div className="report-main-grid"><section className="panel report-engagement"><div className="panel-heading"><div><div className="eyebrow">LEARNER ENGAGEMENT</div><h2>{reportTab} over time</h2></div><span className="chart-legend"><i /> Active learners</span></div><EngagementChart /></section><section className="panel report-categories"><div className="panel-heading"><div><div className="eyebrow">LEARNING CATEGORIES</div><h2>Popular subjects</h2></div></div>{[['Cloud & infrastructure', 82, 'blue'], ['AI & data', 68, 'purple'], ['Security', 54, 'orange'], ['Developer tools', 39, 'green']].map(([label, value, color]) => <div className="category-stat" key={label}><div><span>{label}</span><b>{value}%</b></div><ProgressBar value={value} color={color} /></div>)}</section></div><div className="panel report-courses"><div className="panel-heading"><div><div className="eyebrow">TOP PERFORMING COURSES</div><h2>Course engagement</h2></div><button className="link-button">View all courses <ArrowRight size={14} /></button></div><div className="table-wrap"><table className="data-table"><thead><tr><th>COURSE</th><th>ENROLLED</th><th>COMPLETION RATE</th><th>ASSESSMENT PASS</th><th>AVG. PROGRESS</th></tr></thead><tbody>{courses.slice(0, 4).map((course, index) => <tr key={course.id}><td><div className="report-course-cell"><div className={`tiny-course-icon art-${course.color}`}>{course.icon}</div><span><b>{course.title}</b><small>{course.code}</small></span></div></td><td>{[486, 342, 286, 224][index]}</td><td><span className="table-positive">{[82, 74, 69, 88][index]}%</span></td><td>{[91, 84, 79, 94][index]}%</td><td>{[76, 62, 58, 81][index]}%</td></tr>)}</tbody></table></div></div></>;
}

export default App;

export const colleagueDirectory = [
  { id: 'kranthi-reddy', displayName: 'Kranthi Reddy', email: 'v-kthimmayap@microsoft.com', role: 'Student' },
  { id: 'piyushi-gupta', displayName: 'Piyushi Gupta', email: 'v-piyugupta@microsoft.com', role: 'Student' },
  { id: 'mohammed-patel', displayName: 'Mohammed Patel', email: 'v-mohapatel@microsoft.com', role: 'Instructor' },
  { id: 'akarshit-srivastava', displayName: 'Akarshit Srivastava', email: 'v-akarshits@microsoft.com', role: 'Instructor' },
  { id: 'meghana-setty', displayName: 'Meghana Setty', email: 'v-meshetty@microsoft.com', role: 'Administrator' },
  { id: 'haji-mukthar', displayName: 'Haji Mukthar', email: 'v-hamukthar@microsoft.com', role: 'Administrator' },
];

export const colleaguesById = Object.fromEntries(colleagueDirectory.map((colleague) => [colleague.id, colleague]));

export const demoUsers = colleagueDirectory.map(({ id, ...colleague }) => ({
  userId: `guest-${id}`,
  ...colleague,
  status: 'Active',
  profile: {},
}));

export const guestPreviewProfiles = {
  Student: demoUsers[0],
  Instructor: demoUsers[2],
  Administrator: demoUsers[4],
};

export const courses = [
  { id: 'az900', title: 'Azure Fundamentals', code: 'AZ-900', category: 'Cloud', difficulty: 'Beginner', duration: '8 hours', instructorId: 'mohammed-patel', enrolledUserIds: ['kranthi-reddy', 'piyushi-gupta'], progress: 68, enrolled: true, color: 'blue', icon: '☁', description: 'Build your cloud confidence. Explore core Azure services, cloud concepts, security, and pricing.' },
  { id: 'az104', title: 'Azure Administrator', code: 'AZ-104', category: 'Cloud', difficulty: 'Intermediate', duration: '24 hours', instructorId: 'akarshit-srivastava', enrolledUserIds: ['kranthi-reddy', 'piyushi-gupta'], progress: 34, enrolled: true, color: 'purple', icon: '▦', description: 'Learn to implement, manage, and monitor identity, governance, storage, and compute in Azure.' },
  { id: 'az500', title: 'Azure Security Technologies', code: 'AZ-500', category: 'Security', difficulty: 'Advanced', duration: '18 hours', instructorId: 'mohammed-patel', enrolledUserIds: ['kranthi-reddy', 'piyushi-gupta'], progress: 0, enrolled: true, color: 'orange', icon: '◇', description: 'Build the skills to manage identity, implement platform protection, and secure data and applications.' },
  { id: 'ai900', title: 'Azure AI Fundamentals', code: 'AI-900', category: 'AI & data', difficulty: 'Beginner', duration: '10 hours', instructorId: 'akarshit-srivastava', enrolledUserIds: ['piyushi-gupta'], progress: 100, enrolled: true, color: 'teal', icon: '✳', description: 'Discover machine learning, computer vision, NLP, and generative AI on Microsoft Azure.' },
  { id: 'ai102', title: 'Azure AI Engineer Associate', code: 'AI-102', category: 'AI & data', difficulty: 'Intermediate', duration: '20 hours', instructorId: 'mohammed-patel', enrolledUserIds: [], progress: 0, enrolled: false, color: 'pink', icon: '✦', description: 'Design and implement AI solutions using Azure AI services, Azure AI Search, and Azure OpenAI.' },
  { id: 'arch', title: 'Azure Infrastructure & Architecture', code: 'AZ-305', category: 'Architecture', difficulty: 'Advanced', duration: '16 hours', instructorId: 'akarshit-srivastava', enrolledUserIds: [], progress: 0, enrolled: false, color: 'indigo', icon: '⌘', description: 'Design resilient infrastructure solutions for identity, governance, data, and business continuity.' },
  { id: 'network', title: 'Azure Networking Fundamentals', code: 'AZ-700', category: 'Networking', difficulty: 'Intermediate', duration: '12 hours', instructorId: 'mohammed-patel', enrolledUserIds: [], progress: 0, enrolled: false, color: 'cyan', icon: '⌁', description: 'Connect and protect Azure resources with virtual networks, routing, load balancing, and private access.' },
  { id: 'devops', title: 'Azure DevOps Fundamentals', code: 'AZ-400', category: 'DevOps', difficulty: 'Intermediate', duration: '14 hours', instructorId: 'akarshit-srivastava', enrolledUserIds: [], progress: 0, enrolled: false, color: 'green', icon: '⟳', description: 'Plan, build, and deliver software with modern DevOps practices and Azure tooling.' },
];

export const lessons = [
  { title: 'Welcome to Azure', duration: '4 min', type: 'video' },
  { title: 'What is cloud computing?', duration: '12 min', type: 'video' },
  { title: 'Cloud deployment models', duration: '8 min', type: 'video' },
  { title: 'Knowledge check: cloud concepts', duration: '5 min', type: 'quiz' },
  { title: 'Explore Azure regions', duration: 'PDF · 2.4 MB', type: 'document' },
  { title: 'Azure architecture fundamentals', duration: '18 min', type: 'video' },
];

export const assignments = [
  { id: 1, title: 'Cloud architecture diagram', courseId: 'az900', course: 'Azure Fundamentals', studentId: 'kranthi-reddy', instructorId: 'mohammed-patel', due: 'Nov 28, 2026', status: 'In Progress', detail: 'Create a cloud architecture diagram for a sample retail application. Include compute, storage, networking, and security services. Submit your diagram with a short explanation of your design choices.' },
  { id: 2, title: 'Identity & access review', courseId: 'az104', course: 'Azure Administrator', studentId: 'piyushi-gupta', instructorId: 'akarshit-srivastava', due: 'Nov 30, 2026', status: 'Not Started', detail: 'Review the provided scenario and recommend an identity and access strategy. Address role-based access control, least privilege, and access reviews.' },
  { id: 3, title: 'AI responsible use reflection', courseId: 'ai900', course: 'Azure AI Fundamentals', studentId: 'piyushi-gupta', instructorId: 'akarshit-srivastava', due: 'Dec 04, 2026', status: 'Submitted', detail: 'Write a short reflection on responsible AI principles and how they apply to a real-world AI solution.' },
  { id: 4, title: 'Secure a storage account', courseId: 'az104', course: 'Azure Administrator', studentId: 'kranthi-reddy', instructorId: 'akarshit-srivastava', due: 'Nov 20, 2026', status: 'Graded', detail: 'Configure and document a secure Azure Storage account following the course lab.' },
  { id: 5, title: 'Virtual network security lab', courseId: 'az500', course: 'Azure Security Technologies', studentId: 'kranthi-reddy', instructorId: 'mohammed-patel', due: 'Nov 24, 2026', status: 'Under Review', detail: 'Configure network security groups and private connectivity for the sample Azure environment. Include a short explanation of your security choices.' },
  { id: 6, title: 'Incident response tabletop', courseId: 'az500', course: 'Azure Security Technologies', studentId: 'piyushi-gupta', instructorId: 'mohammed-patel', due: 'Nov 22, 2026', status: 'Rejected', detail: 'Document an incident response plan for the supplied cloud security scenario. Update the submission to include clear containment and recovery steps.' },
];

export const quizQuestions = [
  { type: 'single', question: 'Which Azure service provides virtual machines on demand?', options: ['Azure Functions', 'Azure Virtual Machines', 'Azure Cosmos DB', 'Azure DevOps'], answer: 1 },
  { type: 'truefalse', question: 'Azure availability zones are physically separate locations within an Azure region.', options: ['True', 'False'], answer: 0 },
  { type: 'multi', question: 'Which are benefits of cloud computing? Select all that apply.', options: ['High availability', 'Unlimited free resources', 'Scalability', 'Global reach'], answer: [0, 2, 3] },
];

export const notifications = [
  { icon: 'CalendarDays', title: 'Assessment coming up', text: 'Azure Fundamentals assessment is scheduled for Friday, Nov 27.', colleagueId: 'kranthi-reddy', time: '2 hours ago', unread: true },
  { icon: 'FileCheck2', title: 'Assignment submitted', text: 'AI responsible use reflection was submitted successfully.', colleagueId: 'piyushi-gupta', time: 'Yesterday', unread: true },
  { icon: 'Award', title: 'Certification earned', text: 'Azure AI Fundamentals was earned.', colleagueId: 'piyushi-gupta', time: 'Nov 18', unread: false },
  { icon: 'BookOpen', title: 'New course assigned', text: 'Azure Administrator has been added to the learning plan.', colleagueId: 'kranthi-reddy', time: 'Nov 15', unread: false },
];

/* ==========================================================================
   PURAL KERALA MOTOR DRIVING SCHOOL — DEMO DATA & LOCALSTORAGE STORE
   12 Licence Only + 18 Learning Students, 4 Instructors, Interconnected
   Payments, Class History, WhatsApp Logs, Activities & Notifications
   ========================================================================== */

const STORAGE_KEY = 'pural_kerala_driving_school_v1';

const DEFAULT_WA_TEMPLATE = `Hello {student_name},

We have successfully received your payment of {amount} towards your driving school fees.

Payment Details:
Amount Received: {amount}
Payment Method: {method}
Total Fees: {total_fee}
Previously Paid: {previously_paid}
Total Paid: {total_paid}
Remaining Balance: {remaining_balance}

Thank you for choosing {school_name}.

Happy Learning and Drive Safely!

{school_name}`;

function formatINR(amount) {
  const num = Number(amount) || 0;
  return '₹' + num.toLocaleString('en-IN');
}

function getPaymentStatus(totalFee, amountPaid) {
  const total = Number(totalFee) || 0;
  const paid = Number(amountPaid) || 0;
  if (total <= 0 || paid >= total) return 'Paid';
  if (paid > 0) return 'Partially Paid';
  return 'Pending';
}

function getLearningStatus(completed, total = 25) {
  if (completed <= 0) return 'Not Started';
  if (completed >= total) return 'Completed';
  if (completed >= Math.floor(total * 0.8)) return 'Almost Completed';
  return 'In Progress';
}

function buildWhatsAppMessage(template, data, schoolName) {
  return (template || DEFAULT_WA_TEMPLATE)
    .replaceAll('{student_name}', data.studentName)
    .replaceAll('{amount}', formatINR(data.amount))
    .replaceAll('{method}', data.method)
    .replaceAll('{total_fee}', formatINR(data.totalFee))
    .replaceAll('{previously_paid}', formatINR(data.previouslyPaid))
    .replaceAll('{total_paid}', formatINR(data.totalPaid))
    .replaceAll('{remaining_balance}', formatINR(data.remainingBalance))
    .replaceAll('{school_name}', schoolName);
}

function generateInitialData() {
  const settings = {
    schoolName: 'Pural Kerala Motor Driving School',
    schoolLogo: 'assets/logo.jpg',
    schoolPhone: '+91 484 265 4411',
    whatsappBusinessNumber: '+91 98470 55000',
    schoolAddress: 'NH Bypass Road, Pulikkal, Malappuram, Kerala 673637',
    defaultClassCount: 25,
    defaultClassDuration: 4,
    currency: 'INR',
    paymentTemplate: DEFAULT_WA_TEMPLATE,
    userName: 'Rajesh Nair',
    userEmail: 'admin@puralkeralamotors.in',
  };

  const instructors = [
    {
      id: 'INS-001',
      employeeId: 'EMP-PK-101',
      name: 'Arun Kumar',
      phone: '9847011201',
      whatsapp: '9847011201',
      joiningDate: '2021-04-12',
      status: 'Active',
      specialization: 'LMV & MCWG',
    },
    {
      id: 'INS-002',
      employeeId: 'EMP-PK-102',
      name: 'Suresh Babu',
      phone: '9847011202',
      whatsapp: '9847011202',
      joiningDate: '2022-01-18',
      status: 'Active',
      specialization: 'LMV & Highway',
    },
    {
      id: 'INS-003',
      employeeId: 'EMP-PK-103',
      name: 'Manoj Varghese',
      phone: '9847011203',
      whatsapp: '9847011203',
      joiningDate: '2022-08-05',
      status: 'Active',
      specialization: 'LMV, MCWG & Heavy',
    },
    {
      id: 'INS-004',
      employeeId: 'EMP-PK-104',
      name: 'Deepa Krishnan',
      phone: '9847011204',
      whatsapp: '9847011204',
      joiningDate: '2023-06-15',
      status: 'Active',
      specialization: 'LMV & Two-Wheeler',
    },
  ];

  // 12 LICENCE ONLY STUDENTS (No 25-class fields at all)
  const licenceRaw = [
    ['Arjun Menon', '9847120101', '9847120199', '1997-03-14', 'Male', 'Kondotty, Malappuram', 'LMV + MCWG', 'KL10-2026-88101', '2026-07-12', 'INS-001', 4500, [4500], 'Renewal & smart card upgrade'],
    ['Sneha Thomas', '9847120102', '', '1999-08-22', 'Female', 'Feroke, Kozhikode', 'LMV', 'KL11-2026-88102', '2026-08-03', '', 3500, [2000, 1500], 'Learner test cleared, slot booked'],
    ['Nikhil Raj', '9847120103', '9447120103', '1995-11-09', 'Male', 'Ramanattukara, Kozhikode', 'MCWG', 'KL11-2026-88103', '2026-08-19', 'INS-002', 2800, [1500], 'Pending RTO fee receipt'],
    ['Aishwarya Pillai', '9847120104', '', '2001-01-27', 'Female', 'Pulikkal, Malappuram', 'LMV + MCWG', 'KL10-2026-88104', '2026-09-04', '', 4500, [4500], 'Documents verified at desk'],
    ['Jithin Joseph', '9847120105', '9745120105', '1993-05-16', 'Male', 'Manjeri, Malappuram', 'Heavy / Transport', 'KL10-2026-88105', '2026-09-21', 'INS-003', 6500, [3000], 'Badge endorsement required'],
    ['Kavya Suresh', '9847120106', '', '2000-12-05', 'Female', 'Chelembra, Malappuram', 'LMV', 'KL10-2026-88106', '2026-10-06', '', 3500, [], 'Submitted form, fee due next week'],
    ['Riyas Muhammed', '9847120107', '9562120107', '1996-07-19', 'Male', 'Vengara, Malappuram', 'LMV + MCWG', 'KL10-2026-88107', '2026-10-18', 'INS-001', 4500, [2500], 'Driving test scheduled Dec 18'],
    ['Meera Nair', '9847120108', '', '1998-04-11', 'Female', 'Kottakkal, Malappuram', 'Renewal', 'KL10-2026-88108', '2026-11-02', '', 2200, [2200], 'Medical certificate attached'],
    ['Sreejith K', '9847120109', '9895120109', '1994-09-30', 'Male', 'Beypore, Kozhikode', 'LMV', 'KL11-2026-88109', '2026-11-11', 'INS-002', 3500, [2000], 'Address change + licence issue'],
    ['Divya Mathew', '9847120110', '', '2002-02-14', 'Female', 'Thirurangadi, Malappuram', 'MCWG', 'KL10-2026-88110', '2026-11-22', '', 2800, [2800], 'Completed biometrics'],
    ['Harishankar V', '9847120111', '9446120111', '1991-06-25', 'Male', 'Calicut University PO', 'LMV + MCWG', 'KL10-2026-88111', '2026-12-01', 'INS-003', 4500, [1500], 'Slot awaiting confirmation'],
    ['Reshma Das', '9847120112', '', '1999-10-08', 'Female', 'Pulikkal Town, Malappuram', 'LMV', 'KL10-2026-88112', '2026-12-05', '', 3500, [], 'New walk-in application'],
  ];

  // 18 LEARNING STUDENTS (Every student has 25-class / 100-hour programme)
  // Includes exact prompt milestones: 0/25, 3/25, 8/25, 12/25 (Rahul Kumar), 20/25, 25/25
  const learningRaw = [
    ['Rahul Kumar', '9876543210', '9847099101', '1998-06-15', 'Male', 'Pulikkal, Malappuram', 'LMV + MCWG', '2026-10-05', 'INS-001', 10000, [3000], 12, 'Morning 7 AM batch, confident in city traffic'],
    ['Anjali Menon', '9847230201', '', '2001-09-12', 'Female', 'Kondotty, Malappuram', 'LMV', '2026-12-04', 'INS-004', 9500, [4000], 0, 'Newly enrolled, first session scheduled tomorrow'],
    ['Vishnu Prasad', '9847230202', '9745230202', '1999-02-20', 'Male', 'Feroke, Kozhikode', 'LMV + MCWG', '2026-11-24', 'INS-001', 10500, [5000], 3, 'Practising clutch control and steering'],
    ['Fathima Beevi', '9847230203', '', '2000-05-08', 'Female', 'Kottakkal, Malappuram', 'LMV', '2026-11-08', 'INS-004', 9500, [5000, 4500], 8, 'Consistent attendance, good road awareness'],
    ['Muhammed Shafeeq', '9847230204', '9562230204', '1996-11-17', 'Male', 'Vengara, Malappuram', 'LMV + MCWG', '2026-09-10', 'INS-002', 10500, [6000, 4500], 20, 'Almost ready for RTO H-track and road test'],
    ['Lakshmi Nair', '9847230205', '', '1997-04-03', 'Female', 'Ramanattukara, Kozhikode', 'LMV', '2026-07-20', 'INS-004', 9500, [5000, 4500], 25, 'Completed all 25 classes (100 hours) cleanly'],
    ['Akshay Krishnan', '9847230206', '9895230206', '2002-01-19', 'Male', 'Manjeri, Malappuram', 'LMV + MCWG', '2026-12-02', 'INS-003', 10500, [], 0, 'Evening batch preference, awaiting first fee'],
    ['Neha George', '9847230207', '', '1998-08-29', 'Female', 'Chelembra, Malappuram', 'LMV', '2026-11-20', 'INS-004', 9500, [4500], 2, 'Started ground manoeuvres'],
    ['Salman Faris', '9847230208', '9447230208', '1995-03-11', 'Male', 'Pulikkal, Malappuram', 'LMV + MCWG', '2026-11-12', 'INS-002', 10500, [5500], 5, 'Good gear shifting'],
    ['Gopika Ramesh', '9847230209', '', '2001-07-24', 'Female', 'Calicut University PO', 'LMV', '2026-10-28', 'INS-004', 9500, [3000, 3000], 7, 'Working on reverse parking'],
    ['Abhijith S', '9847230210', '9847990210', '1999-12-01', 'Male', 'Kondotty, Malappuram', 'LMV + MCWG', '2026-10-16', 'INS-001', 10500, [7000], 10, 'Steady progress on NH highway'],
    ['Shilpa Vijayan', '9847230211', '', '1996-10-14', 'Female', 'Beypore, Kozhikode', 'LMV', '2026-10-02', 'INS-002', 9500, [9500], 14, 'Evening 4 PM slot'],
    ['Nabeel Ahmed', '9847230212', '9746230212', '1994-05-28', 'Male', 'Thirurangadi, Malappuram', 'LMV + MCWG', '2026-09-22', 'INS-003', 11000, [6000, 2000], 16, 'Practising 8-track & hill start'],
    ['Aswathy Mohan', '9847230213', '', '2000-03-07', 'Female', 'Feroke, Kozhikode', 'LMV', '2026-09-14', 'INS-001', 9500, [5000], 19, 'Needs 1 more week for H-test readiness'],
    ['Midhun Chandran', '9847230214', '9544230214', '1997-11-23', 'Male', 'Pulikkal, Malappuram', 'LMV + MCWG', '2026-08-28', 'INS-003', 10500, [10500], 21, 'Almost completed, mock test passed'],
    ['Suhail K P', '9847230215', '', '1993-01-16', 'Male', 'Vengara, Malappuram', 'Heavy / Transport', '2026-08-18', 'INS-003', 14000, [7000, 4000], 22, 'Heavy vehicle practical sessions'],
    ['Devika Sunil', '9847230216', '9847660216', '2001-06-09', 'Female', 'Manjeri, Malappuram', 'LMV', '2026-08-05', 'INS-002', 9500, [9500], 24, 'Final 1 class remaining before sign-off'],
    ['Pranav Unni', '9847230217', '', '1998-09-18', 'Male', 'Kondotty, Malappuram', 'LMV + MCWG', '2026-07-14', 'INS-001', 10500, [6000, 4500], 25, 'Programme completed, licence test passed'],
  ];

  const students = [];
  const payments = [];
  const whatsappLogs = [];
  const activities = [];
  const notifications = [];

  let paySeq = 1001;
  let waSeq = 5001;
  let actSeq = 9001;
  const methods = ['UPI', 'Cash', 'Bank Transfer', 'UPI'];
  const insNameById = Object.fromEntries(instructors.map((i) => [i.id, i.name]));

  // Build Licence Only Students
  licenceRaw.forEach((row, idx) => {
    const [
      name, whatsapp, altPhone, dob, gender, address,
      licenceType, appNo, enrollDate, instructorId, totalFee, payAmounts, notes,
    ] = row;
    const id = `PK-LO-${String(idx + 1).padStart(3, '0')}`;
    const totalPaid = payAmounts.reduce((a, b) => a + b, 0);
    const pendingAmount = Math.max(0, totalFee - totalPaid);

    students.push({
      id,
      category: 'licence_only',
      name,
      whatsapp,
      altPhone,
      dob,
      gender,
      address,
      licenceType,
      licenceAppNo: appNo,
      enrollmentDate: enrollDate,
      instructorId: instructorId || '',
      totalFee,
      amountPaid: totalPaid,
      pendingAmount,
      paymentStatus: getPaymentStatus(totalFee, totalPaid),
      notes,
      archived: false,
      createdAt: `${enrollDate}T09:30:00`,
    });

    let runningPaid = 0;
    payAmounts.forEach((amt, pIdx) => {
      const payId = `PAY-${paySeq++}`;
      const prevPaid = runningPaid;
      runningPaid += amt;
      const rem = Math.max(0, totalFee - runningPaid);
      const method = methods[(idx + pIdx) % methods.length];
      const payDate = pIdx === 0 ? enrollDate : shiftDate(enrollDate, 14);
      payments.push({
        id: payId,
        studentId: id,
        studentName: name,
        studentCategory: 'licence_only',
        whatsapp,
        amount: amt,
        date: payDate,
        method,
        reference: method === 'Cash' ? `RCPT-${paySeq}` : `TXN${paySeq}KL`,
        notes: pIdx === 0 ? 'Initial licence service fee' : 'Balance fee settlement',
        recordedBy: pIdx % 2 === 0 ? 'Reception Desk' : 'Rajesh Nair (Admin)',
        previouslyPaid: prevPaid,
        totalPaidAfter: runningPaid,
        remainingAfter: rem,
        createdAt: `${payDate}T11:15:00`,
      });

      const msgText = buildWhatsAppMessage(
        settings.paymentTemplate,
        {
          studentName: name,
          amount: amt,
          method,
          totalFee,
          previouslyPaid: prevPaid,
          totalPaid: runningPaid,
          remainingBalance: rem,
        },
        settings.schoolName
      );
      whatsappLogs.push({
        id: `WA-${waSeq++}`,
        studentId: id,
        studentName: name,
        whatsapp,
        messageType: 'Payment Confirmation',
        paymentId: payId,
        amount: amt,
        message: msgText,
        status: 'Sent (Demo)',
        timestamp: `${payDate}T11:16:00`,
      });
    });
  });

  // Build Learning Students
  learningRaw.forEach((row, idx) => {
    const [
      name, whatsapp, altPhone, dob, gender, address,
      licenceType, enrollDate, instructorId, totalFee, payAmounts, completedClasses, notes,
    ] = row;
    const id = `PK-LR-${String(idx + 1).padStart(3, '0')}`;
    const totalPaid = payAmounts.reduce((a, b) => a + b, 0);
    const pendingAmount = Math.max(0, totalFee - totalPaid);
    const totalClasses = settings.defaultClassCount;
    const hoursPerClass = settings.defaultClassDuration;

    // Build realistic class history matching completedClasses
    const classHistory = [];
    for (let c = 1; c <= completedClasses; c++) {
      const classDate = shiftDate(enrollDate, c * 2);
      const assignedInsName =
        c % 5 === 0
          ? instructors[(instructors.findIndex((i) => i.id === instructorId) + 1) % instructors.length].name
          : insNameById[instructorId] || 'Arun Kumar';
      classHistory.push({
        id: `CLS-${id}-${c}`,
        type: 'completed',
        classNumber: c,
        delta: 1,
        hoursDelta: hoursPerClass,
        instructorId,
        instructorName: assignedInsName,
        date: classDate,
        timestamp: `${classDate}T${String(7 + (c % 9)).padStart(2, '0')}:30:00`,
        note: c === totalClasses ? 'Final practical evaluation completed' : '4-hour practical driving session completed',
      });
    }

    students.push({
      id,
      category: 'learning',
      name,
      whatsapp,
      altPhone,
      dob,
      gender,
      address,
      licenceType,
      enrollmentDate: enrollDate,
      instructorId,
      totalFee,
      amountPaid: totalPaid,
      pendingAmount,
      paymentStatus: getPaymentStatus(totalFee, totalPaid),
      notes,
      archived: false,
      totalClasses,
      hoursPerClass,
      completedClasses,
      classHistory,
      createdAt: `${enrollDate}T10:00:00`,
    });

    let runningPaid = 0;
    payAmounts.forEach((amt, pIdx) => {
      const payId = `PAY-${paySeq++}`;
      const prevPaid = runningPaid;
      runningPaid += amt;
      const rem = Math.max(0, totalFee - runningPaid);
      const method = methods[(idx + pIdx) % methods.length];
      const payDate = pIdx === 0 ? enrollDate : shiftDate(enrollDate, 20);
      payments.push({
        id: payId,
        studentId: id,
        studentName: name,
        studentCategory: 'learning',
        whatsapp,
        amount: amt,
        date: payDate,
        method,
        reference: method === 'Cash' ? `RCPT-${paySeq}` : `UPI${paySeq}PK`,
        notes: pIdx === 0 ? 'Programme enrollment installment' : 'Second installment received',
        recordedBy: pIdx % 2 === 0 ? 'Reception Desk' : 'Rajesh Nair (Admin)',
        previouslyPaid: prevPaid,
        totalPaidAfter: runningPaid,
        remainingAfter: rem,
        createdAt: `${payDate}T14:20:00`,
      });

      const msgText = buildWhatsAppMessage(
        settings.paymentTemplate,
        {
          studentName: name,
          amount: amt,
          method,
          totalFee,
          previouslyPaid: prevPaid,
          totalPaid: runningPaid,
          remainingBalance: rem,
        },
        settings.schoolName
      );
      whatsappLogs.push({
        id: `WA-${waSeq++}`,
        studentId: id,
        studentName: name,
        whatsapp,
        messageType: 'Payment Confirmation',
        paymentId: payId,
        amount: amt,
        message: msgText,
        status: 'Sent (Demo)',
        timestamp: `${payDate}T14:21:00`,
      });
    });
  });

  // Sort payments & WA logs newest first
  payments.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  whatsappLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  // Seed Recent Activities
  const seedActivities = [
    { type: 'student', studentId: 'PK-LO-012', title: 'New Licence Only student enrolled', detail: 'Reshma Das registered for LMV licence service', timestamp: '2026-12-06T16:40:00' },
    { type: 'class', studentId: 'PK-LR-001', title: 'Class 12/25 completed', detail: 'Rahul Kumar completed 4 hrs with Arun Kumar (48/100 hrs)', timestamp: '2026-12-06T11:20:00' },
    { type: 'payment', studentId: 'PK-LR-002', title: 'Payment received — ₹4,000', detail: 'Anjali Menon paid ₹4,000 via UPI (Balance ₹5,500)', timestamp: '2026-12-05T15:10:00' },
    { type: 'whatsapp', studentId: 'PK-LR-002', title: 'WhatsApp confirmation sent (Demo)', detail: 'Payment receipt dispatched to +91 9847230201', timestamp: '2026-12-05T15:11:00' },
    { type: 'class_complete', studentId: 'PK-LR-006', title: '25-Class Programme Completed!', detail: 'Lakshmi Nair finished 25/25 classes (100 hours)', timestamp: '2026-12-04T17:00:00' },
    { type: 'student', studentId: 'PK-LR-007', title: 'New Learning student enrolled', detail: 'Akshay Krishnan enrolled in 25-class LMV + MCWG programme', timestamp: '2026-12-02T10:15:00' },
    { type: 'payment', studentId: 'PK-LO-011', title: 'Payment received — ₹1,500', detail: 'Harishankar V paid ₹1,500 via Bank Transfer', timestamp: '2026-12-01T12:30:00' },
  ];
  seedActivities.forEach((a) => activities.push({ id: `ACT-${actSeq++}`, ...a }));

  // Seed Notifications
  const seedNotifs = [
    { id: 'NTF-1', type: 'class_complete', title: 'Programme Completed', message: 'Lakshmi Nair has completed all 25/25 classes (100 hours).', studentId: 'PK-LR-006', timestamp: '2026-12-06T16:10:00', read: false },
    { id: 'NTF-2', type: 'payment', title: 'Payment Received', message: 'Anjali Menon paid ₹4,000 via UPI. WhatsApp confirmation sent (Demo).', studentId: 'PK-LR-002', timestamp: '2026-12-05T15:11:00', read: false },
    { id: 'NTF-3', type: 'warning', title: 'Pending Fee Alert', message: 'Kavya Suresh and Reshma Das have ₹0 paid against their Licence Only fees.', studentId: 'PK-LO-006', timestamp: '2026-12-05T09:00:00', read: false },
    { id: 'NTF-4', type: 'student', title: 'New Learning Enrollment', message: 'Akshay Krishnan enrolled in 25-class programme (0/25 started).', studentId: 'PK-LR-007', timestamp: '2026-12-02T10:15:00', read: true },
  ];
  notifications.push(...seedNotifs);

  return {
    settings,
    instructors,
    students,
    payments,
    whatsappLogs,
    activities,
    notifications,
    session: {
      role: 'admin',
      activeInstructorId: 'INS-001',
    },
  };
}

function shiftDate(isoDate, daysToAdd) {
  const d = new Date(isoDate + 'T00:00:00');
  d.setDate(d.getDate() + daysToAdd);
  const cap = new Date('2026-12-06T00:00:00');
  const finalDate = d > cap ? cap : d;
  return finalDate.toISOString().slice(0, 10);
}

const Store = {
  data: null,
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        this.data = JSON.parse(raw);
        if (!this.data || !Array.isArray(this.data.students)) {
          throw new Error('Invalid stored schema');
        }
        return this.data;
      }
    } catch (e) {
      console.warn('Reinitializing demo store:', e);
    }
    this.data = generateInitialData();
    this.save();
    return this.data;
  },
  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch (e) {
      console.error('Failed saving to localStorage:', e);
    }
  },
  reset() {
    localStorage.removeItem(STORAGE_KEY);
    this.data = generateInitialData();
    this.save();
    return this.data;
  },
};

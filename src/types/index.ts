export type UserRole = 'super_admin' | 'president' | 'treasurer' | 'collector' | 'auditor' | 'member' | (string & {});

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  status: 'active' | 'locked';
  lastLogin?: string;
  password?: string;
  avatar?: string;
  memberId?: string; // Links user account to a Member record (for role === 'member')
  customPermissions?: Record<string, string[]>; // Menu-wise custom user permissions
}

export interface Member {
  id: string;
  name: string;
  email: string;
  phone: string;
  photoUrl?: string;
  joinDate: string;
  status: 'active' | 'inactive' | 'suspended';
  nomineeName: string;
  nomineeRelation: string;
  nomineePhone: string;
  monthlyFee: number;
}

export interface Collection {
  id: string;
  memberId: string;
  memberName: string;
  amount: number;
  month: string; // Format: "YYYY-MM"
  date: string; // Format: "YYYY-MM-DD"
  paymentType: 'cash' | 'bank' | 'bkash' | 'nagad' | 'rocket';
  lateFine: number;
  receiptNo: string;
  status: 'paid' | 'due' | 'pending' | 'rejected';
  collectedBy: string; // Collector's name or Treasurer's name or Member Submission
  transactionRef?: string;
  notes?: string;
  approvedBy?: string;
  approvedAt?: string;
  submittedAt?: string;
  isPartial?: boolean;
  isAdvance?: boolean;
  expectedAmount?: number;
  remainingDue?: number;
}

export interface FineWaiver {
  id: string;
  memberId: string;
  month: string; // "YYYY-MM"
  waivedBy: string;
  waivedAt: string;
  reason?: string;
}

export interface DueDemand {
  id: string;
  month: string; // "YYYY-MM"
  title: string;
  dueDate: string; // "YYYY-MM-DD"
  amountType: 'member_fee' | 'fixed';
  fixedAmount?: number;
  lateFine: number;
  applicableTo: 'all' | string; // 'all' or specific memberId
  createdAt: string;
  createdBy: string;
}

export type InvestmentType = 'FDR' | 'DPS' | 'Savings' | 'Business' | 'Loan' | 'Share Market' | 'Mutual Fund' | 'Others';

export interface Investment {
  id: string;
  type: InvestmentType;
  provider: string; // Name of Bank or entity
  principalAmount: number;
  interestRate: number; // Percentage
  startDate: string;
  maturityDate: string;
  status: 'running' | 'matured' | 'closed';
  interestReceived: number;
  notes?: string;
}

export type ExpenseCategory = 'Office Rent' | 'Staff Salary' | 'Utilities' | 'Maintenance' | 'Misc';

export interface Expense {
  id: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  description: string;
  paidBy: string;
}

export interface Transaction {
  id: string;
  date: string;
  type: 'credit' | 'debit';
  account: 'cash' | 'bank' | 'investment';
  amount: number;
  category:
    | 'Collection'
    | 'Investment Deposit'
    | 'Investment Return'
    | 'Interest Income'
    | 'Expense'
    | 'Transfer'
    | 'Loan Repayment'
    | 'Donation'
    | 'Fine'
    | 'Other';
  referenceId: string; // Id of Collection, Investment, Expense, etc.
  description: string;
  balanceAfter: number;
  receivedFrom?: string;
  receivedBy?: string;
  paymentMethod?: 'cash' | 'bank' | 'bkash' | 'nagad' | 'rocket';
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  role: UserRole;
  action: string;
  date: string;
  time: string;
  ipAddress: string;
  device: string;
}

export interface SystemNotification {
  id: string;
  userId?: string; // specific memberId or 'all'
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'alert';
  date: string;
  read: boolean;
  link?: string;
  category?: 'payment' | 'due' | 'notice' | 'loan' | 'general';
  channel?: 'sms' | 'push' | 'broadcast' | 'email' | 'system';
  resentAt?: string;
  resendCount?: number;
  smsStatus?: 'sent' | 'delivered' | 'failed' | 'pending' | 'cancelled';
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
}

export interface DocumentFile {
  id: string;
  name: string;
  size: string;
  type: 'pdf' | 'excel' | 'image' | 'doc';
  uploadedBy: string;
  uploadDate: string;
  category: 'Agreements' | 'Receipts' | 'Bank Statements' | 'Others';
  url: string;
}

// ==================== LOAN MANAGEMENT ====================
export type LoanStatus = 'active' | 'fully_paid' | 'overdue' | 'written_off';
export type LoanType = 'personal' | 'emergency' | 'business' | 'education' | 'other';

export interface LoanRepayment {
  id: string;
  amount: number;
  date: string;
  note?: string;
  recordedBy: string;
}

export interface Loan {
  id: string;
  loanNo: string;             // e.g. FDC-LN-0001
  memberId: string;
  memberName: string;
  loanType: LoanType;
  principalAmount: number;    // Original loan amount
  interestRate: number;       // Annual % rate
  disbursedDate: string;      // When loan was given
  dueDate: string;            // Expected full repayment
  totalPayable: number;       // principalAmount + total interest
  totalRepaid: number;        // Sum of all repayments
  status: LoanStatus;
  purpose: string;
  repayments: LoanRepayment[];
  guarantorName?: string;
  guarantorPhone?: string;
  approvedBy: string;
  notes?: string;
  createdAt: string;
  installmentMonths?: number;
  monthlyInstallment?: number;
}

// ==================== OTP TOKEN ====================
export interface OtpToken {
  id: string;
  email: string;
  otp: string;
  expiresAt: string;          // ISO datetime string
  used: boolean;
  createdAt: string;
}

// ==================== TRASH / RECYCLE BIN (TWO-TIER DELETION) ====================
export type TrashEntityType = 
  | 'member' 
  | 'collection' 
  | 'investment' 
  | 'expense' 
  | 'loan' 
  | 'due_demand' 
  | 'document';

export interface TrashItem {
  id: string;
  originalId: string;
  entityType: TrashEntityType;
  title: string;
  subtitle?: string;
  amount?: number;
  data: any;
  deletedAt: string;
  deletedBy: string;
  reason?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  senderMemberId?: string;
  senderAvatar?: string;
  message: string;
  createdAt: string; // ISO string
  reactions?: Record<string, string[]>; // emoji -> array of user names
}


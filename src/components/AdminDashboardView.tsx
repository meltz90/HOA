import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bot,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Mail,
  Megaphone,
  Menu,
  Palette,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  apiRequest,
  downloadCsv,
  formatPeso,
  formatPesoExact,
  formatShortDate,
} from '../lib/api';
import {
  removeAnnouncementFromFirestore,
  removeHomeownerFromFirestore,
  removePaymentFromFirestore,
} from '../lib/firestoreSync';
import {
  downloadReceiptPdf,
  downloadReportPdf,
  printElementInIframe,
} from '../lib/pdfExport';
import {
  DEFAULT_DOCUMENT_CATEGORIES,
  type AdminModuleKey,
  type AdminUser,
  type Announcement,
  type AuthSession,
  type DashboardKPIs,
  type HoaDocument,
  type Homeowner,
  type LogoPresetKey,
  type MonthlyTrendPoint,
  type PaymentCategory,
  type PaymentMethod,
  type PaymentTransaction,
  type RoleDefinition,
  type ServiceTicket,
  type SmtpSettingsPublic,
  type TenantConfig,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
  type WorkforceRecord,
} from '../types/hoa';
import { AiAssistantPanel } from './AiAssistantPanel';
import { HoaBrandLogo } from './HoaBrandLogo';
import { SmtpSettingsPanel } from './SmtpSettingsPanel';
import { UsersRolesPanel } from './UsersRolesPanel';

interface AdminDashboardViewProps {
  activeModule: AdminModuleKey;
  onSelectModule: (mod: AdminModuleKey) => void;
  session: AuthSession | null;
  onRequireAdminAuth: () => void;
  tenant: TenantConfig;
  kpis: DashboardKPIs;
  collectionsTrend: MonthlyTrendPoint[];
  homeowners: Homeowner[];
  payments: PaymentTransaction[];
  tickets: ServiceTicket[];
  announcements: Announcement[];
  documents: HoaDocument[];
  workforce: WorkforceRecord[];
  adminUsers: AdminUser[];
  roles: RoleDefinition[];
  allowedModules?: AdminModuleKey[];
  smtp?: SmtpSettingsPublic;
  onOpenPaymentModal: (
    homeownerId?: string,
    prefill?: {
      method?: PaymentMethod;
      category?: PaymentCategory;
      period?: string;
      amount?: number;
    }
  ) => void;
  onOpenSoaModal: (homeownersList: Homeowner[], mode: 'single' | 'bulk') => void;
  onRefreshData: () => Promise<void>;
  onUpdateTenantLocal: (next: TenantConfig) => void;
  onReportError?: (err: unknown, title?: string) => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  activeModule,
  onSelectModule,
  session,
  onRequireAdminAuth,
  tenant,
  kpis,
  collectionsTrend,
  homeowners,
  payments,
  tickets,
  announcements,
  documents,
  workforce,
  adminUsers,
  roles,
  allowedModules,
  smtp,
  onOpenPaymentModal,
  onOpenSoaModal,
  onRefreshData,
  onUpdateTenantLocal,
  onReportError,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const reportSectionRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'with_balance' | 'paid'>('all');
  const [ticketFilter, setTicketFilter] = useState<'All' | TicketStatus>('All');
  const [docCategoryFilter, setDocCategoryFilter] = useState<string>('All');
  const [selectedDoc, setSelectedDoc] = useState<HoaDocument | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Forms state
  const [showAddHomeowner, setShowAddHomeowner] = useState(false);
  const [newHoName, setNewHoName] = useState('');
  const [newHoLot, setNewHoLot] = useState('');
  const [newHoBlock, setNewHoBlock] = useState('');
  const [newHoEmail, setNewHoEmail] = useState('');
  const [newHoPhone, setNewHoPhone] = useState('');

  const [showAddTicket, setShowAddTicket] = useState(false);
  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketCat, setTicketCat] = useState<TicketCategory>('Road & Drainage');
  const [ticketPriority, setTicketPriority] = useState<TicketPriority>('Medium');

  const [showAddAnnouncement, setShowAddAnnouncement] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annCategory, setAnnCategory] = useState<Announcement['category']>('Community Update');
  const [annSummary, setAnnSummary] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annImageUrl, setAnnImageUrl] = useState('');
  const [annPinned, setAnnPinned] = useState(true);

  const [showAddDoc, setShowAddDoc] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<string>(DEFAULT_DOCUMENT_CATEGORIES[1]);
  const [docType, setDocType] = useState<HoaDocument['fileType']>('PDF');
  const [docDesc, setDocDesc] = useState('');

  // Customize HOA state
  const [customForm, setCustomForm] = useState<TenantConfig>(tenant);
  const [savingCustom, setSavingCustom] = useState(false);
  const [newDocCategoryInput, setNewDocCategoryInput] = useState('');
  const [savingDocCategories, setSavingDocCategories] = useState(false);

  // Edit & Delete state for Homeowners / Billing Ledger
  const [editingHomeownerId, setEditingHomeownerId] = useState<string | null>(null);
  const [editHoName, setEditHoName] = useState('');
  const [editHoLot, setEditHoLot] = useState('');
  const [editHoBlock, setEditHoBlock] = useState('');
  const [editHoEmail, setEditHoEmail] = useState('');
  const [editHoPhone, setEditHoPhone] = useState('');
  const [editHoStatus, setEditHoStatus] = useState<Homeowner['status']>('active');
  const [editHoDues, setEditHoDues] = useState('0');
  const [editHoOther, setEditHoOther] = useState('0');
  const [editHoBonds, setEditHoBonds] = useState('0');
  const [editHoLastPaid, setEditHoLastPaid] = useState('');
  const [confirmDeleteHomeownerId, setConfirmDeleteHomeownerId] = useState<string | null>(null);

  // Edit & Delete state for Payments
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [editPayCategory, setEditPayCategory] = useState<PaymentCategory>('Monthly Dues');
  const [editPayPeriod, setEditPayPeriod] = useState('');
  const [editPayMethod, setEditPayMethod] = useState<PaymentMethod>('GCash');
  const [editPayRef, setEditPayRef] = useState('');
  const [editPayAmount, setEditPayAmount] = useState('0');
  const [editPayStatus, setEditPayStatus] = useState<PaymentTransaction['status']>('Paid');
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState<string | null>(null);

  // Edit & Delete state for Announcements
  const [editingAnnouncementId, setEditingAnnouncementId] = useState<string | null>(null);
  const [editAnnTitle, setEditAnnTitle] = useState('');
  const [editAnnCategory, setEditAnnCategory] =
    useState<Announcement['category']>('Community Update');
  const [editAnnSummary, setEditAnnSummary] = useState('');
  const [editAnnContent, setEditAnnContent] = useState('');
  const [editAnnImageUrl, setEditAnnImageUrl] = useState('');
  const [editAnnPinned, setEditAnnPinned] = useState(false);
  const [confirmDeleteAnnouncementId, setConfirmDeleteAnnouncementId] = useState<string | null>(
    null
  );

  const configuredDocCategories = useMemo(
    () =>
      tenant.documentCategories && tenant.documentCategories.length > 0
        ? tenant.documentCategories
        : DEFAULT_DOCUMENT_CATEGORIES,
    [tenant.documentCategories]
  );

  useEffect(() => {
    setCustomForm({
      ...tenant,
      documentCategories:
        tenant.documentCategories && tenant.documentCategories.length > 0
          ? tenant.documentCategories
          : DEFAULT_DOCUMENT_CATEGORIES,
    });
  }, [tenant]);

  useEffect(() => {
    if (configuredDocCategories.length > 0 && !configuredDocCategories.includes(docCategory)) {
      setDocCategory(configuredDocCategories[0]);
    }
  }, [configuredDocCategories, docCategory]);

  useEffect(() => {
    if (actionError && onReportError) {
      onReportError(actionError, 'HOA Operation Error');
    }
  }, [actionError, onReportError]);

  const isAdmin = session?.role === 'admin';
  const disabledModulesSet = useMemo(
    () =>
      new Set<AdminModuleKey>(
        (tenant.disabledModules ?? []).filter((m) => m !== 'users_roles')
      ),
    [tenant.disabledModules]
  );
  const isModuleDisabled = disabledModulesSet.has(activeModule);
  const effectiveAllowedModules = isAdmin
    ? allowedModules ?? session?.allowedModules ?? []
    : null;
  const isModuleAllowed =
    !effectiveAllowedModules || effectiveAllowedModules.includes(activeModule);

  const ensureAdmin = (): boolean => {
    if (!isAdmin) {
      onRequireAdminAuth();
      return false;
    }
    return true;
  };

  const navItems: Array<{ key: AdminModuleKey; label: string; icon: React.ReactNode }> = [
    { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: 'homeowners', label: 'Homeowners', icon: <Users className="w-4 h-4" /> },
    {
      key: 'billing',
      label: 'Billing & Collections',
      icon: <FileSpreadsheet className="w-4 h-4" />,
    },
    { key: 'soa', label: 'Statement of Account', icon: <FileText className="w-4 h-4" /> },
    { key: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" /> },
    { key: 'tickets', label: 'Service Requests', icon: <Wrench className="w-4 h-4" /> },
    { key: 'reports', label: 'Reports & Analytics', icon: <BarChart3 className="w-4 h-4" /> },
    { key: 'documents', label: 'Documents', icon: <FolderOpen className="w-4 h-4" /> },
    { key: 'announcements', label: 'Announcements', icon: <Megaphone className="w-4 h-4" /> },
    { key: 'workforce', label: 'Workforce & Payroll', icon: <Building2 className="w-4 h-4" /> },
    { key: 'ai', label: 'AI Assistant', icon: <Bot className="w-4 h-4" /> },
    { key: 'users_roles', label: 'Users & Roles', icon: <Shield className="w-4 h-4" /> },
    { key: 'smtp', label: 'SMTP & Email Alerts', icon: <Mail className="w-4 h-4" /> },
    { key: 'customize', label: 'System Customization', icon: <Palette className="w-4 h-4" /> },
  ];

  const visibleNavItems = navItems.filter((item) => {
    if (disabledModulesSet.has(item.key)) return false;
    if (effectiveAllowedModules && !effectiveAllowedModules.includes(item.key)) return false;
    return true;
  });

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setActionError('Please upload a PNG, JPG, or WebP logo image.');
      return;
    }
    if (file.size > 500 * 1024) {
      setActionError('Logo image must be under 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomForm((prev) => ({
          ...prev,
          logoType: 'custom',
          customLogoDataUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnnouncementImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'create' | 'edit'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setActionError('Please attach a PNG, JPG, or WebP image for the announcement.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      if (rawDataUrl.length <= 450_000) {
        if (target === 'create') setAnnImageUrl(rawDataUrl);
        else setEditAnnImageUrl(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1200;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setActionError('Unable to process the selected image.');
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        if (compressed.length > 700_000) {
          setActionError('Announcement image is too large even after compression. Please choose a smaller image.');
          return;
        }
        if (target === 'create') setAnnImageUrl(compressed);
        else setEditAnnImageUrl(compressed);
      };
      img.onerror = () => setActionError('Unable to read the selected image file.');
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const filteredHomeowners = useMemo(() => {
    return homeowners.filter((h) => {
      const totalBal = h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance;
      if (balanceFilter === 'with_balance' && totalBal === 0) return false;
      if (balanceFilter === 'paid' && totalBal > 0) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        h.name.toLowerCase().includes(q) ||
        h.lot.toLowerCase().includes(q) ||
        h.block.toLowerCase().includes(q) ||
        h.email.toLowerCase().includes(q)
      );
    });
  }, [homeowners, balanceFilter, searchQuery]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => (ticketFilter === 'All' ? true : t.status === ticketFilter));
  }, [tickets, ticketFilter]);

  const filteredDocs = useMemo(() => {
    return documents.filter((d) =>
      docCategoryFilter === 'All' ? true : d.category === docCategoryFilter
    );
  }, [documents, docCategoryFilter]);

  const handleAddHomeowner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAdmin()) return;
    setActionError(null);
    try {
      await apiRequest('/api/homeowners', {
        method: 'POST',
        token: session!.token,
        body: {
          name: newHoName,
          lot: newHoLot,
          block: newHoBlock,
          email: newHoEmail,
          phone: newHoPhone,
        },
      });
      setNewHoName('');
      setNewHoLot('');
      setNewHoBlock('');
      setNewHoEmail('');
      setNewHoPhone('');
      setShowAddHomeowner(false);
      setActionBanner('New homeowner unit added to the HOA roster.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add homeowner.');
    }
  };

  const startEditHomeowner = (h: Homeowner) => {
    if (!ensureAdmin()) return;
    setConfirmDeleteHomeownerId(null);
    setEditingHomeownerId(h.id);
    setEditHoName(h.name);
    setEditHoLot(h.lot);
    setEditHoBlock(h.block);
    setEditHoEmail(h.email);
    setEditHoPhone(h.phone);
    setEditHoStatus(h.status);
    setEditHoDues(String(h.monthlyDuesBalance));
    setEditHoOther(String(h.otherCollectionsBalance));
    setEditHoBonds(String(h.bondsBalance));
    setEditHoLastPaid(h.lastPaidPeriod);
  };

  const handleSaveEditHomeowner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAdmin() || !editingHomeownerId) return;
    setActionError(null);
    try {
      await apiRequest(`/api/homeowners/${editingHomeownerId}`, {
        method: 'PATCH',
        token: session!.token,
        body: {
          name: editHoName.trim(),
          lot: editHoLot.trim(),
          block: editHoBlock.trim(),
          email: editHoEmail.trim(),
          phone: editHoPhone.trim(),
          status: editHoStatus,
          monthlyDuesBalance: Math.max(0, Number(editHoDues) || 0),
          otherCollectionsBalance: Math.max(0, Number(editHoOther) || 0),
          bondsBalance: Math.max(0, Number(editHoBonds) || 0),
          lastPaidPeriod: editHoLastPaid.trim(),
        },
      });
      setEditingHomeownerId(null);
      setActionBanner('Homeowner and ledger balances updated.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update homeowner.');
    }
  };

  const handleDeleteHomeowner = async (id: string) => {
    if (!ensureAdmin()) return;
    setActionError(null);
    try {
      await apiRequest(`/api/homeowners/${id}`, {
        method: 'DELETE',
        token: session!.token,
      });
      if (auth.currentUser) {
        await removeHomeownerFromFirestore(id);
      }
      setConfirmDeleteHomeownerId(null);
      if (editingHomeownerId === id) setEditingHomeownerId(null);
      setActionBanner('Homeowner removed from directory and billing ledger.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete homeowner.');
    }
  };

  const handleRefundPayment = async (paymentId: string) => {
    if (!ensureAdmin()) return;
    setActionError(null);
    try {
      await apiRequest(`/api/payments/${paymentId}/refund`, {
        method: 'POST',
        token: session!.token,
      });
      setActionBanner('Payment refunded and homeowner ledger balance restored.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Refund failed.');
    }
  };

  const startEditPayment = (p: PaymentTransaction) => {
    if (!ensureAdmin()) return;
    setConfirmDeletePaymentId(null);
    setEditingPaymentId(p.id);
    setEditPayCategory(p.category);
    setEditPayPeriod(p.period);
    setEditPayMethod(p.method);
    setEditPayRef(p.referenceNo);
    setEditPayAmount(String(p.amount));
    setEditPayStatus(p.status);
  };

  const handleSaveEditPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAdmin() || !editingPaymentId) return;
    setActionError(null);
    const amountNum = Number(editPayAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setActionError('Please enter a valid positive payment amount.');
      return;
    }
    try {
      await apiRequest(`/api/payments/${editingPaymentId}`, {
        method: 'PATCH',
        token: session!.token,
        body: {
          category: editPayCategory,
          period: editPayPeriod.trim(),
          method: editPayMethod,
          referenceNo: editPayRef.trim(),
          amount: amountNum,
          status: editPayStatus,
        },
      });
      setEditingPaymentId(null);
      setActionBanner('Payment record updated.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update payment.');
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!ensureAdmin()) return;
    setActionError(null);
    try {
      await apiRequest(`/api/payments/${paymentId}`, {
        method: 'DELETE',
        token: session!.token,
      });
      if (auth.currentUser) {
        await removePaymentFromFirestore(paymentId);
      }
      setConfirmDeletePaymentId(null);
      if (editingPaymentId === paymentId) setEditingPaymentId(null);
      setActionBanner('Payment record deleted.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete payment.');
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAdmin()) return;
    setActionError(null);
    try {
      await apiRequest('/api/tickets', {
        method: 'POST',
        token: session!.token,
        body: {
          title: ticketTitle,
          description: ticketDesc,
          category: ticketCat,
          priority: ticketPriority,
        },
      });
      setTicketTitle('');
      setTicketDesc('');
      setShowAddTicket(false);
      setActionBanner('Service request ticket logged.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create ticket.');
    }
  };

  const handleUpdateTicket = async (
    ticketId: string,
    patch: { status?: TicketStatus; assignedStaff?: string; adminNotes?: string }
  ) => {
    if (!ensureAdmin()) return;
    setActionError(null);
    try {
      await apiRequest(`/api/tickets/${ticketId}`, {
        method: 'PATCH',
        token: session!.token,
        body: patch,
      });
      setActionBanner(`Updated service ticket ${ticketId}.`);
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update ticket.');
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAdmin()) return;
    setActionError(null);
    try {
      await apiRequest('/api/announcements', {
        method: 'POST',
        token: session!.token,
        body: {
          title: annTitle,
          category: annCategory,
          summary: annSummary,
          content: annContent,
          imageUrl: annImageUrl.trim() || undefined,
          pinned: annPinned,
        },
      });
      setAnnTitle('');
      setAnnSummary('');
      setAnnContent('');
      setAnnImageUrl('');
      setShowAddAnnouncement(false);
      setActionBanner('Community announcement published to all homeowner portals.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to publish announcement.');
    }
  };

  const startEditAnnouncement = (ann: Announcement) => {
    if (!ensureAdmin()) return;
    setConfirmDeleteAnnouncementId(null);
    setEditingAnnouncementId(ann.id);
    setEditAnnTitle(ann.title);
    setEditAnnCategory(ann.category);
    setEditAnnSummary(ann.summary);
    setEditAnnContent(ann.content);
    setEditAnnImageUrl(ann.imageUrl || '');
    setEditAnnPinned(ann.pinned);
  };

  const handleSaveEditAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAdmin() || !editingAnnouncementId) return;
    setActionError(null);
    try {
      await apiRequest(`/api/announcements/${editingAnnouncementId}`, {
        method: 'PATCH',
        token: session!.token,
        body: {
          title: editAnnTitle.trim(),
          category: editAnnCategory,
          summary: editAnnSummary.trim(),
          content: editAnnContent.trim(),
          imageUrl: editAnnImageUrl.trim(),
          pinned: editAnnPinned,
        },
      });
      setEditingAnnouncementId(null);
      setActionBanner('Announcement updated.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update announcement.');
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!ensureAdmin()) return;
    setActionError(null);
    try {
      await apiRequest(`/api/announcements/${id}`, {
        method: 'DELETE',
        token: session!.token,
      });
      if (auth.currentUser) {
        await removeAnnouncementFromFirestore(id);
      }
      setConfirmDeleteAnnouncementId(null);
      if (editingAnnouncementId === id) setEditingAnnouncementId(null);
      setActionBanner('Announcement removed.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove announcement.');
    }
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAdmin()) return;
    setActionError(null);
    try {
      await apiRequest('/api/documents', {
        method: 'POST',
        token: session!.token,
        body: {
          title: docTitle,
          category: docCategory,
          fileType: docType,
          description: docDesc,
        },
      });
      setDocTitle('');
      setDocDesc('');
      setShowAddDoc(false);
      setActionBanner('Document added to the HOA repository.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add document.');
    }
  };

  const handleClockToggle = async (empId: string) => {
    if (!ensureAdmin()) return;
    setActionError(null);
    try {
      await apiRequest(`/api/workforce/${empId}/clock`, {
        method: 'POST',
        token: session!.token,
      });
      setActionBanner('Employee attendance timestamp updated.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update attendance.');
    }
  };

  const handleCashAdvanceChange = async (empId: string, deduction: number) => {
    if (!ensureAdmin()) return;
    setActionError(null);
    try {
      await apiRequest(`/api/workforce/${empId}`, {
        method: 'PATCH',
        token: session!.token,
        body: { cashAdvanceDeduction: Math.max(0, deduction) },
      });
      setActionBanner('Payroll deduction recalculated.');
      await onRefreshData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update payroll.');
    }
  };

  const persistDocumentCategories = async (nextCats: string[], successMsg: string) => {
    if (!ensureAdmin()) return;
    setActionError(null);
    setSavingDocCategories(true);
    try {
      const res = await apiRequest<{ tenant: TenantConfig }>('/api/tenant', {
        method: 'PATCH',
        token: session!.token,
        body: { documentCategories: nextCats },
      });
      onUpdateTenantLocal(res.tenant);
      setActionBanner(successMsg);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update document categories.');
    } finally {
      setSavingDocCategories(false);
    }
  };

  const handleAddDocumentCategorySetting = async () => {
    if (!ensureAdmin()) return;
    const trimmed = newDocCategoryInput.trim().slice(0, 60);
    if (!trimmed) {
      setActionError('Enter a document category name.');
      return;
    }
    const existing = customForm.documentCategories ?? configuredDocCategories;
    if (existing.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setActionError('That document category already exists.');
      return;
    }
    const nextCats = [...existing, trimmed];
    setCustomForm((prev) => ({ ...prev, documentCategories: nextCats }));
    setNewDocCategoryInput('');
    await persistDocumentCategories(nextCats, `Added document category "${trimmed}".`);
  };

  const handleRemoveDocumentCategorySetting = async (categoryToRemove: string) => {
    if (!ensureAdmin()) return;
    const existing = customForm.documentCategories ?? configuredDocCategories;
    if (existing.length <= 1) {
      setActionError('Keep at least one document category configured.');
      return;
    }
    const nextCats = existing.filter((c) => c !== categoryToRemove);
    setCustomForm((prev) => ({ ...prev, documentCategories: nextCats }));
    await persistDocumentCategories(nextCats, `Removed document category "${categoryToRemove}".`);
  };

  const handleSaveCustomization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAdmin()) return;
    setActionError(null);
    setSavingCustom(true);
    try {
      const res = await apiRequest<{ tenant: TenantConfig }>('/api/tenant', {
        method: 'PATCH',
        token: session!.token,
        body: customForm,
      });
      onUpdateTenantLocal(res.tenant);
      setActionBanner('HOA branding, dues rates, document categories, and payment channels updated.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save customization.');
    } finally {
      setSavingCustom(false);
    }
  };

  // Chart calculations (500K scale matching the image)
  const chartMax = Math.max(500000, ...collectionsTrend.map((p) => p.collected));
  const paidPct = kpis.collectionRate;
  const donutCircumference = 2 * Math.PI * 52;
  const paidStroke = (paidPct / 100) * donutCircumference;

  return (
    <div className="flex min-h-[calc(100vh-64px)] bg-slate-50">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Customizable Deep Sidebar matching HOAhub Laptop Design */}
      <aside
        style={{ backgroundColor: tenant.sidebarColor || '#0B253A' }}
        className={`no-print fixed lg:sticky top-0 lg:top-16 left-0 z-40 h-screen lg:h-[calc(100vh-64px)] w-64 text-slate-200 flex flex-col transition-transform duration-200 shrink-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <HoaBrandLogo className="w-9 h-9 shrink-0" tenant={tenant} />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{tenant.brandName}</p>
              <p className="text-[11px] text-teal-200 truncate">{tenant.brandSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNavItems.map((item) => {
            const active = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  onSelectModule(item.key);
                  setSidebarOpen(false);
                }}
                style={active ? { backgroundColor: tenant.primaryColor || '#0F766E' } : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs text-slate-300 space-y-1">
          <p className="font-semibold text-white truncate">{tenant.subdivisionName}</p>
          <p className="text-[11px] text-slate-400 truncate">
            {isAdmin
              ? `${session?.displayName} · ${session?.roleName || 'Admin'}`
              : 'Preview Mode · Sign in to edit'}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1280px]">
        {/* Contextual Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200 mb-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Open HOA menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 truncate">
                {tenant.hoaName}
              </h1>
              <p className="text-xs text-slate-500">
                HOA Management Dashboard ·{' '}
                {navItems.find((n) => n.key === activeModule)?.label || 'Overview'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!isAdmin && (
              <button
                type="button"
                onClick={onRequireAdminAuth}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Admin Sign In
              </button>
            )}
          </div>
        </div>

        {actionBanner && (
          <div className="mb-5 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
            <span className="font-medium">{actionBanner}</span>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              className="text-emerald-700 hover:text-emerald-900 font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {actionError && (
          <div className="mb-5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-3">
            <span className="font-medium">{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-red-700 hover:text-red-900 font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {isModuleDisabled ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 max-w-lg mx-auto my-8">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              Module Disabled by Super Administrator
            </h2>
            <p className="text-xs text-slate-600">
              <strong>
                {navItems.find((n) => n.key === activeModule)?.label || activeModule}
              </strong>{' '}
              is currently turned off system-wide. A Super Administrator can re-enable it under
              Users &amp; Roles → System Modules.
            </p>
            {visibleNavItems.length > 0 && (
              <button
                type="button"
                onClick={() => onSelectModule(visibleNavItems[0].key)}
                style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                className="px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
              >
                Go to {visibleNavItems[0].label}
              </button>
            )}
          </div>
        ) : !isModuleAllowed ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 max-w-lg mx-auto my-8">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              Page Restricted by Role Policy
            </h2>
            <p className="text-xs text-slate-600">
              Your assigned role (<strong>{session?.roleName}</strong>) does not have permission to
              view or manage{' '}
              <strong>
                {navItems.find((n) => n.key === activeModule)?.label || activeModule}
              </strong>
              . Contact a Super Administrator to update role permissions.
            </p>
            {visibleNavItems.length > 0 && (
              <button
                type="button"
                onClick={() => onSelectModule(visibleNavItems[0].key)}
                style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                className="px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
              >
                Go to {visibleNavItems[0].label}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* DASHBOARD MODULE */}
        {activeModule === 'dashboard' && (
          <div className="space-y-6">
            {/* 4 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <p className="text-xs font-medium text-slate-500">Collections (This Month)</p>
                <p className="mt-2 text-2xl font-bold text-slate-900 font-mono-num">
                  {formatPeso(kpis.collectionsThisMonth, tenant.currencySymbol)}
                </p>
                <p className="mt-1 text-xs text-emerald-700 font-medium">
                  GCash · Maya · QR PH · Counter
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <p className="text-xs font-medium text-slate-500">Outstanding Dues</p>
                <p className="mt-2 text-2xl font-bold text-slate-900 font-mono-num">
                  {formatPeso(kpis.outstandingDues, tenant.currencySymbol)}
                </p>
                <p className="mt-1 text-xs text-amber-700 font-medium">
                  {kpis.withBalanceCount} homeowner accounts with balance
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <p className="text-xs font-medium text-slate-500">Active Homeowners</p>
                <p className="mt-2 text-2xl font-bold text-slate-900 font-mono-num">
                  {kpis.activeHomeowners}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {tenant.subdivisionName} Roster
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <p className="text-xs font-medium text-slate-500">Collection Rate</p>
                <p className="mt-2 text-2xl font-bold text-emerald-700 font-mono-num">
                  {kpis.collectionRate}%
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {kpis.paidHomeownersCount} of {kpis.activeHomeowners} paid
                </p>
              </div>
            </div>

            {/* Charts Row: Collections Trend + Dues Status */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Collections Trend</h2>
                    <p className="text-xs text-slate-500">Monthly dues &amp; assessments (Jan–Jun)</p>
                  </div>
                  {!disabledModulesSet.has('reports') &&
                    (!effectiveAllowedModules || effectiveAllowedModules.includes('reports')) && (
                      <button
                        type="button"
                        onClick={() => onSelectModule('reports')}
                        className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Full Analytics
                      </button>
                    )}
                </div>

                <div className="grid grid-cols-6 gap-3 items-end h-52 pt-4 pb-2 border-b border-slate-100">
                  {collectionsTrend.map((point) => {
                    const heightPct = Math.max(12, Math.round((point.collected / chartMax) * 100));
                    return (
                      <div key={point.month} className="flex flex-col items-center h-full justify-end">
                        <span className="text-[11px] font-mono-num text-slate-500 mb-1.5">
                          {formatPeso(Math.round(point.collected / 1000), tenant.currencySymbol)}K
                        </span>
                        <div className="w-full max-w-[48px] bg-slate-100 rounded-t-lg h-full flex items-end overflow-hidden">
                          <div
                            className="w-full bg-[#0F766E] hover:bg-[#0D9488] transition-colors rounded-t-lg"
                            style={{ height: `${heightPct}%` }}
                            title={`${point.month}: ${formatPesoExact(point.collected, tenant.currencySymbol)}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-6 gap-3 pt-2 text-center">
                  {collectionsTrend.map((point) => (
                    <span key={point.month} className="text-xs font-medium text-slate-600">
                      {point.month}
                    </span>
                  ))}
                </div>
              </div>

              {/* Dues Status Donut */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Dues Status</h2>
                  <p className="text-xs text-slate-500">Active homeowner standing</p>
                </div>

                <div className="my-4 flex items-center justify-center">
                  <div className="relative w-40 h-40">
                    <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90">
                      <circle
                        cx="64"
                        cy="64"
                        r="52"
                        fill="none"
                        stroke="#F97316"
                        strokeWidth="14"
                      />
                      <circle
                        cx="64"
                        cy="64"
                        r="52"
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="14"
                        strokeDasharray={`${paidStroke} ${donutCircumference}`}
                        strokeLinecap="butt"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-2xl font-bold text-slate-900 font-mono-num">
                        {kpis.activeHomeowners}
                      </span>
                      <span className="text-xs text-slate-500">Homeowners</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-100 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-700 font-medium">
                      Paid ({kpis.paidHomeownersCount})
                    </span>
                    <span className="font-mono-num font-bold text-emerald-700">
                      {kpis.collectionRate}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-700 font-medium">
                      With Balance ({kpis.withBalanceCount})
                    </span>
                    <span className="font-mono-num font-bold text-amber-700">
                      {100 - kpis.collectionRate}%
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Row: Recent Payments + Community Updates + Service Tickets */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Recent Payments */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-bold text-slate-900">Recent Payments</h2>
                  {!disabledModulesSet.has('payments') &&
                    (!effectiveAllowedModules || effectiveAllowedModules.includes('payments')) && (
                      <button
                        type="button"
                        onClick={() => onSelectModule('payments')}
                        className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        View All
                      </button>
                    )}
                </div>
                <div className="divide-y divide-slate-100">
                  {payments.slice(0, 4).map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {p.unitLabel}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {p.category} ({p.period}) · {p.method}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-bold text-slate-900 font-mono-num">
                          {formatPeso(p.amount, tenant.currencySymbol)}
                        </p>
                        <p
                          className={`text-[11px] font-medium ${
                            p.status === 'Paid' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {p.status}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Community Updates */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-bold text-slate-900">Community Updates</h2>
                  {!disabledModulesSet.has('announcements') &&
                    (!effectiveAllowedModules ||
                      effectiveAllowedModules.includes('announcements')) && (
                      <button
                        type="button"
                        onClick={() => onSelectModule('announcements')}
                        className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        View All
                      </button>
                    )}
                </div>
                <div className="space-y-4">
                  {announcements.slice(0, 2).map((ann) => (
                    <div key={ann.id} className="flex items-start gap-3">
                      {ann.imageUrl && (
                        <img
                          src={ann.imageUrl}
                          alt={ann.title}
                          referrerPolicy="no-referrer"
                          className="w-20 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">{ann.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {ann.publishedAt} · {ann.category}
                        </p>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">{ann.summary}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Service Request Ticketing Summary */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-bold text-slate-900">Service Requests</h2>
                  {!disabledModulesSet.has('tickets') &&
                    (!effectiveAllowedModules || effectiveAllowedModules.includes('tickets')) && (
                      <button
                        type="button"
                        onClick={() => onSelectModule('tickets')}
                        className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        Manage Queue
                      </button>
                    )}
                </div>
                <div className="divide-y divide-slate-100">
                  {tickets.slice(0, 3).map((t) => (
                    <div key={t.id} className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 truncate">{t.title}</p>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            t.status === 'Resolved'
                              ? 'text-emerald-700'
                              : t.status === 'In Progress'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {t.id} · {t.unitLabel} · {t.priority} Priority
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* HOMEOWNERS DIRECTORY */}
        {activeModule === 'homeowners' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search homeowner, lot, block, or email..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
                  {(['all', 'with_balance', 'paid'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setBalanceFilter(f)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        balanceFilter === f
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f === 'all' ? 'All Units' : f === 'with_balance' ? 'With Balance' : 'Paid'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (ensureAdmin()) setShowAddHomeowner(!showAddHomeowner);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#0B253A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add Homeowner
                </button>
              </div>
            </div>

            {showAddHomeowner && (
              <form
                onSubmit={handleAddHomeowner}
                className="bg-white border border-slate-200 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
              >
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={newHoName}
                  onChange={(e) => setNewHoName(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <input
                  type="text"
                  required
                  placeholder="Lot (e.g. Lot 22)"
                  value={newHoLot}
                  onChange={(e) => setNewHoLot(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <input
                  type="text"
                  required
                  placeholder="Block (e.g. Block 4)"
                  value={newHoBlock}
                  onChange={(e) => setNewHoBlock(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <input
                  type="email"
                  required
                  placeholder="Email address"
                  value={newHoEmail}
                  onChange={(e) => setNewHoEmail(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Mobile"
                    value={newHoPhone}
                    onChange={(e) => setNewHoPhone(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {editingHomeownerId && (
              <form
                onSubmit={handleSaveEditHomeowner}
                className="bg-white border border-teal-300 rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Edit Homeowner Profile ({editHoLot}, {editHoBlock})
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingHomeownerId(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Full Name"
                    value={editHoName}
                    onChange={(e) => setEditHoName(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Lot"
                    value={editHoLot}
                    onChange={(e) => setEditHoLot(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Block"
                    value={editHoBlock}
                    onChange={(e) => setEditHoBlock(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Email"
                    value={editHoEmail}
                    onChange={(e) => setEditHoEmail(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                  <input
                    type="text"
                    placeholder="Mobile"
                    value={editHoPhone}
                    onChange={(e) => setEditHoPhone(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                  <div className="flex gap-2">
                    <select
                      value={editHoStatus}
                      onChange={(e) => setEditHoStatus(e.target.value as Homeowner['status'])}
                      className="flex-1 px-2.5 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="active">Active</option>
                      <option value="pending_activation">Pending</option>
                      <option value="inactive">Inactive</option>
                    </select>
                    <button
                      type="submit"
                      style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                      className="px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Homeowner</th>
                      <th className="text-left px-4 py-3 font-semibold">Unit</th>
                      <th className="text-left px-4 py-3 font-semibold">Portal Status</th>
                      <th className="text-right px-4 py-3 font-semibold">Total Balance</th>
                      <th className="text-right px-4 py-3 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredHomeowners.map((h) => {
                      const totalBal =
                        h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance;
                      return (
                        <tr key={h.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{h.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {isAdmin ? `${h.email} · ${h.phone}` : 'Resident Unit'}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-slate-700 font-medium">
                            {h.lot}, {h.block}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-medium ${
                                h.accountActivated ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {h.accountActivated ? 'Activated' : 'Pending Activation'}
                            </span>
                            <span className="text-slate-400"> · Last Paid {h.lastPaidPeriod}</span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900">
                            {formatPesoExact(totalBal, tenant.currencySymbol)}
                          </td>
                          <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenSoaModal([h], 'single')}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer"
                            >
                              SOA
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenPaymentModal(h.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0F766E] text-white hover:bg-[#0D9488] font-medium cursor-pointer"
                            >
                              Pay / Post
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditHomeowner(h)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer"
                              aria-label={`Edit ${h.name}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteHomeownerId === h.id ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteHomeowner(h.id)}
                                  className="px-2 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 font-semibold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteHomeownerId(null)}
                                  className="px-2 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  if (ensureAdmin()) setConfirmDeleteHomeownerId(h.id);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-medium cursor-pointer"
                                aria-label={`Delete ${h.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* BILLING & COLLECTIONS */}
        {activeModule === 'billing' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <p className="text-xs text-slate-500">Standard Monthly Dues Rate</p>
                <p className="mt-1.5 text-xl font-bold text-slate-900 font-mono-num">
                  {formatPesoExact(tenant.monthlyDuesAmount, tenant.currencySymbol)}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">Billed monthly per lot</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <p className="text-xs text-slate-500">Other Collections Receivable</p>
                <p className="mt-1.5 text-xl font-bold text-slate-900 font-mono-num">
                  {formatPesoExact(
                    homeowners.reduce((s, h) => s + h.otherCollectionsBalance, 0),
                    tenant.currencySymbol
                  )}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">RFID, rentals &amp; special fees</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <p className="text-xs text-slate-500">Construction &amp; Security Bonds</p>
                <p className="mt-1.5 text-xl font-bold text-slate-900 font-mono-num">
                  {formatPesoExact(
                    homeowners.reduce((s, h) => s + h.bondsBalance, 0),
                    tenant.currencySymbol
                  )}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">Active renovation deposits</p>
              </div>
            </div>

            {editingHomeownerId && (
              <form
                onSubmit={handleSaveEditHomeowner}
                className="bg-white border border-teal-300 rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Edit Billing Ledger Balances — {editHoLot}, {editHoBlock} ({editHoName})
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingHomeownerId(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Monthly Dues ({tenant.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={editHoDues}
                      onChange={(e) => setEditHoDues(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono-num border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Other Collections ({tenant.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={editHoOther}
                      onChange={(e) => setEditHoOther(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono-num border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Bonds ({tenant.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={editHoBonds}
                      onChange={(e) => setEditHoBonds(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono-num border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Last Paid Period
                    </label>
                    <input
                      type="text"
                      value={editHoLastPaid}
                      onChange={(e) => setEditHoLastPaid(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                      className="w-full px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
                    >
                      Save Balances
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">
                  Itemized Homeowner Billing Ledger
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenPaymentModal(undefined, { method: 'Manual Payment' })}
                  className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                >
                  Post Collection
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Unit &amp; Owner</th>
                      <th className="text-right px-4 py-3 font-semibold">Monthly Dues</th>
                      <th className="text-right px-4 py-3 font-semibold">Other Collections</th>
                      <th className="text-right px-4 py-3 font-semibold">Bonds</th>
                      <th className="text-right px-4 py-3 font-semibold">Total Due</th>
                      <th className="text-right px-4 py-3 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {homeowners.map((h) => {
                      const total =
                        h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance;
                      return (
                        <tr key={h.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <span className="font-semibold text-slate-900">
                              {h.lot}, {h.block}
                            </span>{' '}
                            <span className="text-slate-500">· {h.name}</span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num">
                            {formatPesoExact(h.monthlyDuesBalance, tenant.currencySymbol)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num">
                            {formatPesoExact(h.otherCollectionsBalance, tenant.currencySymbol)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num">
                            {formatPesoExact(h.bondsBalance, tenant.currencySymbol)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900">
                            {formatPesoExact(total, tenant.currencySymbol)}
                          </td>
                          <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenPaymentModal(h.id)}
                              className="text-teal-700 hover:underline font-semibold cursor-pointer"
                            >
                              Collect
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditHomeowner(h)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer"
                              aria-label={`Edit ledger for ${h.name}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteHomeownerId === h.id ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteHomeowner(h.id)}
                                  className="px-2 py-1 rounded-lg bg-red-600 text-white hover:bg-red-700 font-semibold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteHomeownerId(null)}
                                  className="px-2 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  if (ensureAdmin()) setConfirmDeleteHomeownerId(h.id);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-medium cursor-pointer"
                                aria-label={`Delete ledger for ${h.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* STATEMENT OF ACCOUNT (PER-HOMEOWNER & BULK PDF) */}
        {activeModule === 'soa' && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Statement of Account Center
                </h2>
                <p className="text-xs text-slate-500">
                  Generate per-homeowner SOA statements or export Bulk SOA PDFs for all active
                  homeowners.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSoaModal(homeowners, 'bulk')}
                className="px-4 py-2.5 rounded-xl bg-[#0B253A] hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Bulk SOA PDF ({homeowners.length} Active)
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {homeowners.map((h) => {
                const total = h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance;
                return (
                  <div
                    key={h.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {h.lot}, {h.block} — {h.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Last Paid: {h.lastPaidPeriod} · Balance:{' '}
                        <span className="font-mono-num font-semibold text-slate-900">
                          {formatPesoExact(total, tenant.currencySymbol)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSoaModal([h], 'single')}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      Preview SOA
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* PAYMENTS HISTORY & REFUNDS */}
        {activeModule === 'payments' && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Integrated Payments &amp; Official Receipts
                </h2>
                <p className="text-xs text-slate-500">
                  Real-time GCash, Maya, QR PH, and Cash/Check settlement ledger with refund
                  support.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenPaymentModal()}
                className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                New Payment / OR
              </button>
            </div>

            {editingPaymentId && (
              <form
                onSubmit={handleSaveEditPayment}
                className="bg-white border border-teal-300 rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Edit Payment Record (
                    {payments.find((p) => p.id === editingPaymentId)?.orNumber})
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingPaymentId(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <select
                    value={editPayCategory}
                    onChange={(e) => setEditPayCategory(e.target.value as PaymentCategory)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="Monthly Dues">Monthly Dues</option>
                    <option value="Other Collections">Other Collections</option>
                    <option value="Construction Bond">Construction Bond</option>
                    <option value="Clubhouse Rental">Clubhouse Rental</option>
                    <option value="Sticker Fee">Sticker Fee</option>
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Period (e.g. Jul 2025)"
                    value={editPayPeriod}
                    onChange={(e) => setEditPayPeriod(e.target.value)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-xl"
                  />
                  <select
                    value={editPayMethod}
                    onChange={(e) => setEditPayMethod(e.target.value as PaymentMethod)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="GCash">GCash</option>
                    <option value="Maya">Maya</option>
                    <option value="QR PH">QR PH</option>
                    <option value="Manual Payment">Manual Payment</option>
                    <option value="Cash / Check">Cash / Check</option>
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Reference #"
                    value={editPayRef}
                    onChange={(e) => setEditPayRef(e.target.value)}
                    className="px-3 py-2 text-xs font-mono-num border border-slate-300 rounded-xl"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={editPayAmount}
                    onChange={(e) => setEditPayAmount(e.target.value)}
                    className="px-3 py-2 text-xs font-mono-num font-bold border border-slate-300 rounded-xl"
                  />
                  <div className="flex gap-2">
                    <select
                      value={editPayStatus}
                      onChange={(e) =>
                        setEditPayStatus(e.target.value as PaymentTransaction['status'])
                      }
                      className="flex-1 px-2.5 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="Paid">Paid</option>
                      <option value="Pending Verification">Pending Verification</option>
                      <option value="Refunded">Refunded</option>
                    </select>
                    <button
                      type="submit"
                      style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                      className="px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Official Receipt</th>
                      <th className="text-left px-4 py-3 font-semibold">Unit</th>
                      <th className="text-left px-4 py-3 font-semibold">Category</th>
                      <th className="text-left px-4 py-3 font-semibold">Channel &amp; Ref</th>
                      <th className="text-right px-4 py-3 font-semibold">Amount</th>
                      <th className="text-left px-4 py-3 font-semibold">Status</th>
                      <th className="text-right px-4 py-3 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono-num font-semibold text-slate-900">
                          {p.orNumber}
                          <div className="text-[11px] text-slate-400 font-sans">
                            {formatShortDate(p.paidAt)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-800 font-medium">{p.unitLabel}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {p.category} · {p.period}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-slate-700">
                          {p.method} · {p.referenceNo}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900">
                          {formatPesoExact(p.amount, tenant.currencySymbol)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold ${
                              p.status === 'Paid'
                                ? 'text-emerald-700'
                                : p.status === 'Refunded'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => downloadReceiptPdf(tenant, p)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-teal-200 text-teal-700 hover:bg-teal-50 font-medium cursor-pointer"
                            title="Save Official Receipt PDF"
                            aria-label={`Download PDF receipt for ${p.orNumber}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditPayment(p)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer"
                            aria-label={`Edit ${p.orNumber}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {p.status === 'Paid' && (
                            <button
                              type="button"
                              onClick={() => handleRefundPayment(p.id)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-amber-200 text-amber-800 hover:bg-amber-50 font-medium cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Refund
                            </button>
                          )}
                          {confirmDeletePaymentId === p.id ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeletePayment(p.id)}
                                className="px-2 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePaymentId(null)}
                                className="px-2 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (ensureAdmin()) setConfirmDeletePaymentId(p.id);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-medium cursor-pointer"
                              aria-label={`Delete ${p.orNumber}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* SERVICE REQUEST TICKETING */}
        {activeModule === 'tickets' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
                {(['All', 'Open', 'In Progress', 'Resolved'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setTicketFilter(status)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                      ticketFilter === status
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (ensureAdmin()) setShowAddTicket(!showAddTicket);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#0B253A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Log Maintenance Ticket
              </button>
            </div>

            {showAddTicket && (
              <form
                onSubmit={handleCreateTicket}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Issue summary (e.g. Street light repair)"
                    value={ticketTitle}
                    onChange={(e) => setTicketTitle(e.target.value)}
                    className="sm:col-span-1 px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                  <select
                    value={ticketCat}
                    onChange={(e) => setTicketCat(e.target.value as TicketCategory)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="Road & Drainage">Road &amp; Drainage</option>
                    <option value="Street Lighting">Street Lighting</option>
                    <option value="Security & Gate">Security &amp; Gate</option>
                    <option value="Landscaping">Landscaping</option>
                    <option value="Plumbing / Water">Plumbing / Water</option>
                    <option value="Clubhouse Facility">Clubhouse Facility</option>
                  </select>
                  <select
                    value={ticketPriority}
                    onChange={(e) => setTicketPriority(e.target.value as TicketPriority)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="Low">Low Priority</option>
                    <option value="Medium">Medium Priority</option>
                    <option value="High">High Priority</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={2}
                  placeholder="Describe exact block/lot location and maintenance details..."
                  value={ticketDesc}
                  onChange={(e) => setTicketDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Create Service Ticket
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {filteredTickets.map((t) => (
                <div
                  key={t.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono-num font-semibold text-slate-900">{t.id}</span>
                      <span>·</span>
                      <span>{t.category}</span>
                      <span>·</span>
                      <span>
                        {t.homeownerName} ({t.unitLabel})
                      </span>
                      <span>·</span>
                      <span
                        className={`font-semibold ${
                          t.priority === 'High' || t.priority === 'Urgent'
                            ? 'text-red-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {t.priority} Priority
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{t.title}</h3>
                    <p className="text-xs text-slate-600">{t.description}</p>
                    {t.adminNotes && (
                      <p className="text-xs text-teal-800 pt-1">Admin Note: {t.adminNotes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Status for ${t.id}`}
                      value={t.status}
                      onChange={(e) =>
                        handleUpdateTicket(t.id, { status: e.target.value as TicketStatus })
                      }
                      className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white cursor-pointer"
                    >
                      <option value="Open">Open</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Resolved">Resolved</option>
                      <option value="Closed">Closed</option>
                    </select>

                    <select
                      aria-label={`Assignee for ${t.id}`}
                      value={t.assignedStaff}
                      onChange={(e) =>
                        handleUpdateTicket(t.id, { assignedStaff: e.target.value })
                      }
                      className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white cursor-pointer"
                    >
                      <option value="Unassigned">Unassigned</option>
                      <option value="Engr. Danilo Perez (Maintenance Lead)">
                        Engr. Danilo Perez
                      </option>
                      <option value="Sgt. Ramon Tolentino (Head Security)">
                        Sgt. Ramon Tolentino
                      </option>
                      <option value="Noel Garcia (Groundskeeper)">Noel Garcia</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* REPORTS & ANALYTICS */}
        {activeModule === 'reports' && (
          <div ref={reportSectionRef} className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Real-Time Financial &amp; Collection Reports
                </h2>
                <p className="text-xs text-slate-500">
                  Download Homeowner Balance Reports and Collection Monitoring ledgers for HOA board
                  audits.
                </p>
              </div>
              <div className="no-print flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv('hoa-homeowner-balances.csv', [
                      ['Unit', 'Homeowner', 'Monthly Dues', 'Other Collections', 'Bonds', 'Last Paid'],
                      ...homeowners.map((h) => [
                        `${h.lot} ${h.block}`,
                        h.name,
                        h.monthlyDuesBalance,
                        h.otherCollectionsBalance,
                        h.bondsBalance,
                        h.lastPaidPeriod,
                      ]),
                    ])
                  }
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export Balances CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadReportPdf(tenant, kpis, homeowners, payments)}
                  className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Save PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    printElementInIframe(
                      reportSectionRef.current,
                      `${tenant.brandName} Financial Report`
                    )
                  }
                  className="px-3.5 py-2 rounded-xl bg-[#0B253A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Print Report
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Channel Settlement Mix</h3>
                {(['GCash', 'Maya', 'QR PH', 'Manual Payment', 'Cash / Check'] as const).map((ch) => {
                  const total = payments
                    .filter((p) => p.method === ch && p.status === 'Paid')
                    .reduce((s, p) => s + p.amount, 0);
                  return (
                    <div
                      key={ch}
                      className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0 text-xs"
                    >
                      <span className="font-medium text-slate-700">{ch}</span>
                      <span className="font-mono-num font-bold text-slate-900">
                        {formatPesoExact(total, tenant.currencySymbol)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Homeowner Delinquency Watchlist
                </h3>
                {homeowners
                  .filter(
                    (h) => h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance > 0
                  )
                  .map((h) => {
                    const total =
                      h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance;
                    return (
                      <div
                        key={h.id}
                        className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {h.lot}, {h.block} · {h.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Last Paid: {h.lastPaidPeriod}
                          </p>
                        </div>
                        <span className="font-mono-num font-bold text-amber-700">
                          {formatPesoExact(total, tenant.currencySymbol)}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* DOCUMENTS REPOSITORY */}
        {activeModule === 'documents' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
                {[
                  'All',
                  ...Array.from(
                    new Set([...configuredDocCategories, ...documents.map((d) => d.category)])
                  ),
                ].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDocCategoryFilter(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                      docCategoryFilter === cat
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                {!disabledModulesSet.has('customize') &&
                  (!effectiveAllowedModules || effectiveAllowedModules.includes('customize')) && (
                    <button
                      type="button"
                      onClick={() => onSelectModule('customize')}
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      Manage Categories
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => {
                    if (ensureAdmin()) setShowAddDoc(!showAddDoc);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#0B253A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Document
                </button>
              </div>
            </div>

            {showAddDoc && (
              <form
                onSubmit={handleAddDocument}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Document title"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                  <select
                    value={docCategory}
                    onChange={(e) => setDocCategory(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    {configuredDocCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as HoaDocument['fileType'])}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="PDF">PDF</option>
                    <option value="DOCX">DOCX</option>
                    <option value="XLSX">XLSX</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Short description..."
                  value={docDesc}
                  onChange={(e) => setDocDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    Document categories are configured under System Customization.
                  </span>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Document
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <p className="text-xs text-slate-500">
                      {doc.category} · {doc.fileType} ({doc.fileSize}) · Updated {doc.updatedAt}
                    </p>
                    <h3 className="mt-1 text-sm font-bold text-slate-900">{doc.title}</h3>
                    <p className="mt-1.5 text-xs text-slate-600">{doc.description}</p>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setSelectedDoc(doc)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      Open Preview
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {selectedDoc && (
              <div className="bg-white border border-slate-300 rounded-2xl p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">{selectedDoc.title}</h3>
                  <button
                    type="button"
                    onClick={() => setSelectedDoc(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Close Preview
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                  {selectedDoc.contentPreview}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* ANNOUNCEMENTS & COMMUNITY UPDATES */}
        {activeModule === 'announcements' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Member Announcements &amp; Community Updates
                </h2>
                <p className="text-xs text-slate-500">
                  Broadcast notices directly to the Homeowner Mobile Portal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (ensureAdmin()) setShowAddAnnouncement(!showAddAnnouncement);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#0B253A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Publish Notice
              </button>
            </div>

            {showAddAnnouncement && (
              <form
                onSubmit={handlePublishAnnouncement}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Announcement Title"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                  <select
                    value={annCategory}
                    onChange={(e) =>
                      setAnnCategory(e.target.value as Announcement['category'])
                    }
                    className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="Community Update">Community Update</option>
                    <option value="Billing Notice">Billing Notice</option>
                    <option value="Advisory">Advisory</option>
                    <option value="Event">Event</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  placeholder="One-line summary"
                  value={annSummary}
                  onChange={(e) => setAnnSummary(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <textarea
                  rows={3}
                  placeholder="Full notice details..."
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Image Attachment (Optional)
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        Attach Image (PNG/JPG)
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => handleAnnouncementImageUpload(e, 'create')}
                          className="sr-only"
                        />
                      </label>
                      {annImageUrl && (
                        <button
                          type="button"
                          onClick={() => setAnnImageUrl('')}
                          className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                        >
                          Remove Image
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Or paste an image URL (https://...)"
                    value={annImageUrl.startsWith('data:') ? '' : annImageUrl}
                    onChange={(e) => setAnnImageUrl(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  {annImageUrl && (
                    <img
                      src={annImageUrl}
                      alt="Announcement attachment preview"
                      referrerPolicy="no-referrer"
                      className="w-44 h-28 object-cover rounded-lg border border-slate-200 bg-white"
                    />
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={annPinned}
                      onChange={(e) => setAnnPinned(e.target.checked)}
                    />
                    Pin to top of Resident Home
                  </label>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Publish Announcement
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-4">
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row gap-4"
                >
                  {editingAnnouncementId === ann.id ? (
                    <form onSubmit={handleSaveEditAnnouncement} className="flex-1 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">
                          Edit Announcement
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingAnnouncementId(null)}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          required
                          placeholder="Announcement Title"
                          value={editAnnTitle}
                          onChange={(e) => setEditAnnTitle(e.target.value)}
                          className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-xl"
                        />
                        <select
                          value={editAnnCategory}
                          onChange={(e) =>
                            setEditAnnCategory(e.target.value as Announcement['category'])
                          }
                          className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                        >
                          <option value="Community Update">Community Update</option>
                          <option value="Billing Notice">Billing Notice</option>
                          <option value="Advisory">Advisory</option>
                          <option value="Event">Event</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        required
                        placeholder="One-line summary"
                        value={editAnnSummary}
                        onChange={(e) => setEditAnnSummary(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                      />
                      <textarea
                        rows={3}
                        placeholder="Full notice details..."
                        value={editAnnContent}
                        onChange={(e) => setEditAnnContent(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                      />
                      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-700">
                            Image Attachment
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                              <Upload className="w-3.5 h-3.5" />
                              Change Image
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(e) => handleAnnouncementImageUpload(e, 'edit')}
                                className="sr-only"
                              />
                            </label>
                            {editAnnImageUrl && (
                              <button
                                type="button"
                                onClick={() => setEditAnnImageUrl('')}
                                className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                              >
                                Remove Image
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="text"
                          placeholder="Or paste an image URL (https://...)"
                          value={editAnnImageUrl.startsWith('data:') ? '' : editAnnImageUrl}
                          onChange={(e) => setEditAnnImageUrl(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                        {editAnnImageUrl && (
                          <img
                            src={editAnnImageUrl}
                            alt="Announcement attachment preview"
                            referrerPolicy="no-referrer"
                            className="w-44 h-28 object-cover rounded-lg border border-slate-200 bg-white"
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editAnnPinned}
                            onChange={(e) => setEditAnnPinned(e.target.checked)}
                          />
                          Pin to top of Resident Home
                        </label>
                        <button
                          type="submit"
                          style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                          className="px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
                        >
                          Save Changes
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      {ann.imageUrl && (
                        <img
                          src={ann.imageUrl}
                          alt={ann.title}
                          referrerPolicy="no-referrer"
                          className="w-full sm:w-44 h-32 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      )}
                      <div className="flex-1 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs text-slate-500">
                              {ann.category} · {ann.publishedAt} · {ann.author}
                            </p>
                            <h3 className="text-base font-bold text-slate-900 mt-0.5">
                              {ann.title}
                            </h3>
                          </div>
                          {isAdmin && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditAnnouncement(ann)}
                                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
                                aria-label="Edit announcement"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              {confirmDeleteAnnouncementId === ann.id ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAnnouncement(ann.id)}
                                    className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 text-xs font-semibold cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteAnnouncementId(null)}
                                    className="px-2 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteAnnouncementId(ann.id)}
                                  className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                                  aria-label="Delete announcement"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                          {ann.content}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* WORKFORCE & PAYROLL */}
        {activeModule === 'workforce' && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <h2 className="text-base font-bold text-slate-900">
                Workforce Attendance &amp; Payroll Support
              </h2>
              <p className="text-xs text-slate-500">
                Track Security &amp; Maintenance Time In / Time Out logs, daily rates, and Cash
                Advance / Loan Deductions.
              </p>
            </div>

            {!isAdmin ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-900">
                  Administrator Sign-In Required
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Employee attendance records, daily payroll rates, and cash advance deductions are
                  protected. Sign in as HOA Administrator to view and manage payroll.
                </p>
                <button
                  type="button"
                  onClick={onRequireAdminAuth}
                  className="px-4 py-2 rounded-xl bg-[#0B253A] text-white text-xs font-semibold cursor-pointer"
                >
                  Sign In as Administrator
                </button>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="text-left px-4 py-3 font-semibold">Staff Member</th>
                        <th className="text-left px-4 py-3 font-semibold">Shift &amp; Clock</th>
                        <th className="text-right px-4 py-3 font-semibold">Days × Rate</th>
                        <th className="text-right px-4 py-3 font-semibold">Cash Advance</th>
                        <th className="text-right px-4 py-3 font-semibold">Net Pay</th>
                        <th className="text-right px-4 py-3 font-semibold">Time Log</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {workforce.map((emp) => (
                        <tr key={emp.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{emp.employeeName}</p>
                            <p className="text-[11px] text-slate-500">{emp.role}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-slate-700">{emp.shift}</p>
                            <p className="text-[11px] text-slate-500 font-mono-num">
                              In: {emp.timeIn || '—'} · Out: {emp.timeOut || '—'}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num">
                            {emp.daysWorked}d × {formatPeso(emp.dailyRate, tenant.currencySymbol)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <input
                              type="number"
                              min={0}
                              step={100}
                              defaultValue={emp.cashAdvanceDeduction}
                              onBlur={(e) =>
                                handleCashAdvanceChange(emp.id, Number(e.target.value))
                              }
                              aria-label={`Cash advance for ${emp.employeeName}`}
                              className="w-24 px-2 py-1 text-right font-mono-num border border-slate-300 rounded-lg"
                            />
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900">
                            {formatPesoExact(emp.netPay, tenant.currencySymbol)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleClockToggle(emp.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                                emp.attendanceStatus === 'On Duty'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5" />
                              {emp.attendanceStatus === 'On Duty' ? 'Time Out' : 'Time In'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ADMIN AI ASSISTANT */}
        {activeModule === 'ai' && (
          <AiAssistantPanel
            session={session}
            onRequireAuth={onRequireAdminAuth}
            tenant={tenant}
            mode="admin"
          />
        )}

        {/* ADMIN USERS & ROLES SETTINGS */}
        {activeModule === 'users_roles' && (
          <UsersRolesPanel
            session={session}
            tenant={tenant}
            adminUsers={adminUsers}
            roles={roles}
            onRequireAdminAuth={onRequireAdminAuth}
            onRefreshData={onRefreshData}
            onBanner={(msg) => {
              setActionError(null);
              setActionBanner(msg);
            }}
            onError={(msg) => {
              setActionBanner(null);
              setActionError(msg);
            }}
          />
        )}

        {/* SMTP & EMAIL NOTIFICATIONS SETTINGS */}
        {activeModule === 'smtp' && (
          <SmtpSettingsPanel
            session={session}
            tenant={tenant}
            initialSmtp={smtp}
            onRequireAdminAuth={onRequireAdminAuth}
            onRefreshData={onRefreshData}
            onBanner={(msg) => {
              setActionError(null);
              setActionBanner(msg);
            }}
            onError={(msg) => {
              setActionBanner(null);
              setActionError(msg);
            }}
          />
        )}

        {/* SYSTEM CUSTOMIZATION PANEL (Logo, Colors, Branding, Payment Channels) */}
        {activeModule === 'customize' && (
          <form
            onSubmit={handleSaveCustomization}
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6 max-w-4xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  System Customization · Logo, Colors &amp; Tenant Branding
                </h2>
                <p className="text-xs text-slate-500">
                  Customize the system logo, color palette, HOA legal branding, dues rates, and
                  digital payment channels.
                </p>
              </div>
              <CheckCircle2 className="w-5 h-5 text-teal-700 shrink-0" />
            </div>

            {/* Logo Customization */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                1. System Logo
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-4 p-4 rounded-2xl border border-slate-200 bg-slate-50 flex items-center gap-3">
                  <HoaBrandLogo className="w-12 h-12 shrink-0" tenant={customForm} />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {customForm.brandName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {customForm.logoType === 'custom' ? 'Custom Uploaded Logo' : 'Vector Emblem'}
                    </p>
                  </div>
                </div>

                <div className="md:col-span-8 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { key: 'shield_house', label: 'HOAhub Crest' },
                        { key: 'palm_estate', label: 'Palm Estate' },
                        { key: 'modern_gate', label: 'Village Gate' },
                        { key: 'leaf_crest', label: 'Eco Shield' },
                      ] as Array<{ key: LogoPresetKey; label: string }>
                    ).map((preset) => {
                      const selected =
                        customForm.logoType === 'preset' && customForm.logoPreset === preset.key;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() =>
                            setCustomForm({
                              ...customForm,
                              logoType: 'preset',
                              logoPreset: preset.key,
                            })
                          }
                          className={`p-2.5 rounded-xl border text-xs font-medium flex flex-col items-center gap-1.5 cursor-pointer ${
                            selected
                              ? 'border-teal-600 bg-teal-50/70 text-slate-900 ring-1 ring-teal-600'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <HoaBrandLogo
                            className="w-8 h-8"
                            tenant={customForm}
                            presetOverride={preset.key}
                          />
                          <span className="truncate">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                      <Upload className="w-4 h-4" />
                      Upload Custom Logo (PNG/JPG)
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoFileChange}
                        className="sr-only"
                      />
                    </label>
                    {customForm.logoType === 'custom' && (
                      <button
                        type="button"
                        onClick={() =>
                          setCustomForm({
                            ...customForm,
                            logoType: 'preset',
                            customLogoDataUrl: '',
                          })
                        }
                        className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                      >
                        Reset to Preset Logo
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Color Palette Customization */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  2. System Color Theme
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      label: 'HOAhub Teal',
                      primary: '#0F766E',
                      sidebar: '#0B253A',
                      accent: '#10B981',
                    },
                    {
                      label: 'Forest Emerald',
                      primary: '#059669',
                      sidebar: '#064E3B',
                      accent: '#34D399',
                    },
                    {
                      label: 'Royal Slate',
                      primary: '#1D4ED8',
                      sidebar: '#0F172A',
                      accent: '#38BDF8',
                    },
                    {
                      label: 'Warm Heritage',
                      primary: '#B45309',
                      sidebar: '#292524',
                      accent: '#F59E0B',
                    },
                  ].map((palette) => (
                    <button
                      key={palette.label}
                      type="button"
                      onClick={() =>
                        setCustomForm({
                          ...customForm,
                          primaryColor: palette.primary,
                          sidebarColor: palette.sidebar,
                          accentColor: palette.accent,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-200 hover:border-slate-400 text-[11px] font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer"
                    >
                      <span
                        className="w-3 h-3 rounded-full inline-block"
                        style={{ backgroundColor: palette.primary }}
                      />
                      {palette.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Primary Action</p>
                    <p className="text-[11px] font-mono-num text-slate-500">
                      {customForm.primaryColor}
                    </p>
                  </div>
                  <input
                    type="color"
                    aria-label="Primary Action Color"
                    value={customForm.primaryColor}
                    onChange={(e) =>
                      setCustomForm({ ...customForm, primaryColor: e.target.value })
                    }
                    className="w-10 h-9 rounded-lg border border-slate-300 cursor-pointer"
                  />
                </div>

                <div className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Sidebar &amp; Header</p>
                    <p className="text-[11px] font-mono-num text-slate-500">
                      {customForm.sidebarColor}
                    </p>
                  </div>
                  <input
                    type="color"
                    aria-label="Sidebar and Header Color"
                    value={customForm.sidebarColor}
                    onChange={(e) =>
                      setCustomForm({ ...customForm, sidebarColor: e.target.value })
                    }
                    className="w-10 h-9 rounded-lg border border-slate-300 cursor-pointer"
                  />
                </div>

                <div className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Accent Highlight</p>
                    <p className="text-[11px] font-mono-num text-slate-500">
                      {customForm.accentColor}
                    </p>
                  </div>
                  <input
                    type="color"
                    aria-label="Accent Highlight Color"
                    value={customForm.accentColor}
                    onChange={(e) =>
                      setCustomForm({ ...customForm, accentColor: e.target.value })
                    }
                    className="w-10 h-9 rounded-lg border border-slate-300 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Document Categories Management */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  3. Document Categories
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Categories created here appear in the Documents repository dropdown and filter tabs.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(customForm.documentCategories ?? configuredDocCategories).map((cat) => (
                  <span
                    key={cat}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800"
                  >
                    {cat}
                    <button
                      type="button"
                      disabled={savingDocCategories}
                      onClick={() => handleRemoveDocumentCategorySetting(cat)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label={`Remove category ${cat}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 max-w-md">
                <input
                  type="text"
                  placeholder="New document category (e.g. Gate Passes)"
                  value={newDocCategoryInput}
                  onChange={(e) => setNewDocCategoryInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddDocumentCategorySetting();
                    }
                  }}
                  className="flex-1 min-w-[200px] px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
                <button
                  type="button"
                  disabled={savingDocCategories}
                  onClick={() => void handleAddDocumentCategorySetting()}
                  style={{ backgroundColor: customForm.primaryColor || '#0F766E' }}
                  className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Category
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  HOA Full Legal Name
                </label>
                <input
                  type="text"
                  value={customForm.hoaName}
                  onChange={(e) => setCustomForm({ ...customForm, hoaName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subdivision / Village Name
                </label>
                <input
                  type="text"
                  value={customForm.subdivisionName}
                  onChange={(e) =>
                    setCustomForm({ ...customForm, subdivisionName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Portal Brand Wordmark
                </label>
                <input
                  type="text"
                  value={customForm.brandName}
                  onChange={(e) => setCustomForm({ ...customForm, brandName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Standard Monthly Dues ({customForm.currencySymbol})
                </label>
                <input
                  type="number"
                  min={100}
                  value={customForm.monthlyDuesAmount}
                  onChange={(e) =>
                    setCustomForm({
                      ...customForm,
                      monthlyDuesAmount: Number(e.target.value) || 1500,
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  GCash Merchant Number
                </label>
                <input
                  type="text"
                  value={customForm.gcashMerchantNumber}
                  onChange={(e) =>
                    setCustomForm({ ...customForm, gcashMerchantNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Maya Merchant Number
                </label>
                <input
                  type="text"
                  value={customForm.mayaMerchantNumber}
                  onChange={(e) =>
                    setCustomForm({ ...customForm, mayaMerchantNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  QR PH Merchant ID
                </label>
                <input
                  type="text"
                  value={customForm.qrPhMerchantId}
                  onChange={(e) =>
                    setCustomForm({ ...customForm, qrPhMerchantId: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Office Address
                </label>
                <input
                  type="text"
                  value={customForm.officeAddress}
                  onChange={(e) =>
                    setCustomForm({ ...customForm, officeAddress: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={customForm.contactEmail}
                  onChange={(e) =>
                    setCustomForm({ ...customForm, contactEmail: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={savingCustom}
                style={{ backgroundColor: customForm.primaryColor || '#0F766E' }}
                className="px-5 py-2.5 rounded-xl hover:opacity-95 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingCustom ? 'Saving Changes...' : 'Save System Customization'}
              </button>
            </div>
          </form>
        )}
          </>
        )}
      </main>
    </div>
  );
};

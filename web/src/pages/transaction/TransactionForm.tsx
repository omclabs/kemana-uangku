import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiError, apiFetch, getUser } from '../../lib/api';
import {
  INSTALLMENT_OPTIONS, RECURRING_MODES, TRANSACTION_TYPES,
  type Account, type Category, type RecurringMode, type TrackedItem,
  type Transaction, type TransactionInput, type TransactionType,
} from '../../lib/types';
import PageContainer from '../../components/PageContainer';
import PageHeader from '../../components/PageHeader';
import TileLookup from '../../components/TileLookup';
import CategoryBadge from '../../components/CategoryBadge';
import AccountBadge from '../../components/AccountBadge';
import { accountGroup } from '../../lib/accountGroups';
import Calculator from '../../components/Calculator';
import StyledSelect from '../../components/StyledSelect';
import ToggleSwitch from '../../components/ToggleSwitch';
import FieldRow from '../../components/FieldRow';
import { ChevronRightIcon, TagIcon, WalletIcon } from '../../components/compactIcons';
import { toDatetimePreset as toDatetimeLocal } from '../../lib/dateUtils';
import Button from '../../components/Button';
import Field from '../../components/Field';
import ReturnBadge from '../../components/ReturnBadge';
import { inputClass } from '../../components/fieldClass';

// ── Inlined icons ──────────────────────────────────────────────────
function CalcIcon()       { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 10h8M8 14h4M8 18h2"/></svg>; }
function CalendarIcon()   { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>; }
function NoteIcon()       { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>; }
function StoreIcon()      { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l1-5h16l1 5M4 9v11h16V9M4 9a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0"/></svg>; }

function RequiredLabel({ text }: { text: string }) {
  return (
    <span>
      {text}
      <span style={{ color: 'var(--expense)' }}> *</span>
    </span>
  );
}

// ── Formatter ─────────────────────────────────────────────────────
const fmt = new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
});

function normalizeDatePreset(value: string | null): string | null {
  if (!value) return null;
  const dateOnlyMatch = /^(\d{4}-\d{2}-\d{2})$/.exec(value);
  if (dateOnlyMatch) return `${dateOnlyMatch[1]}T00:00`;
  const datetimeMatch = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (datetimeMatch) return value;
  return null;
}

function fromDatetimeLocal(v: string): number {
  return Math.floor(new Date(v).getTime() / 1000);
}

const TYPE_LABEL: Record<TransactionType, string> = { expense: 'Pengeluaran', income: 'Pemasukan', transfer: 'Transfer' };
const MODE_LABEL: Record<RecurringMode, string> = { recurring: 'Berulang', installment: 'Cicilan' };

type LookupTarget    = 'account' | 'transferTo' | 'category';
type CalculatorTarget = 'amount' | 'fee';

export default function TransactionForm() {
  const { id }   = useParams<{ id: string }>();
  const isEdit   = Boolean(id);
  const navigate = useNavigate();
  // A page that opens this form can ask to get the user back, for example the budget page.
  const backTo = (useLocation().state as { backTo?: string } | null)?.backTo ?? '/transactions';
  const [searchParams] = useSearchParams();
  const presetAccountId = searchParams.get('account_id');
  const presetDate = normalizeDatePreset(searchParams.get('date'));
  const presetCategoryId = searchParams.get('category_id');
  const presetTrackedItemId = searchParams.get('tracked_item_id');
  const continueMode = !isEdit && (presetDate !== null || presetAccountId !== null);
  const [user] = useState(() => getUser());
  const assignedAccountIds = useMemo(() => user?.assigned_account_ids ?? [], [user]);
  const lockedAssignedAccountId = user?.role === 'reimbursement' && assignedAccountIds.length === 1
    ? assignedAccountIds[0]
    : null;

  const [type,       setType]       = useState<TransactionType>('expense');
  const [date,       setDate]       = useState(() => presetDate ?? toDatetimeLocal(Math.floor(Date.now() / 1000)));
  const [accountId,  setAccountId]  = useState('');
  const [transferTo, setTransferTo] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [amount,     setAmount]     = useState(0);
  const [note,       setNote]       = useState('');
  const [merchant,   setMerchant]   = useState('');
  const [merchantSuggestions, setMerchantSuggestions] = useState<string[]>([]);
  const [merchantOpen, setMerchantOpen] = useState(false);
  const merchantRootRef = useRef<HTMLDivElement | null>(null);
  const [fee,        setFee]        = useState<number | null>(null);
  const [parentTxId, setParentTxId] = useState<string | null>(null);
  const [paymentTransactionId, setPaymentTransactionId] = useState<string | null>(null);
  const [trackedItemId, setTrackedItemId] = useState('');
  const [refillQuantity, setRefillQuantity] = useState('');
  const [remainingQtyBeforeRefill, setRemainingQtyBeforeRefill] = useState('');

  const [recurringEnabled, setRecurringEnabled] = useState(false);
  const [recurringMode,    setRecurringMode]    = useState<RecurringMode>('recurring');
  const [recurringTotal,   setRecurringTotal]   = useState<number>(INSTALLMENT_OPTIONS[0]);
  const [customTotal,      setCustomTotal]      = useState('');

  const [accounts,   setAccounts]   = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [trackedItems, setTrackedItems] = useState<TrackedItem[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [saving,     setSaving]     = useState(false);
  const [deleting,   setDeleting]   = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [savedTx,    setSavedTx]    = useState<Transaction | null>(null);
  const [returning,  setReturning]  = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnDate, setReturnDate] = useState('');
  const [error,      setError]      = useState<string | null>(null);
  // Status line: where the last entry was saved in continue mode, or why the type changed.
  const [notice,     setNotice]     = useState<string | null>(null);

  const [activeLookup,     setActiveLookup]     = useState<LookupTarget | null>(null);
  const [activeCalculator, setActiveCalculator] = useState<CalculatorTarget | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [accts, cats, items, merchants] = await Promise.all([
          apiFetch<Account[]>('/accounts?include_inactive=true'),
          apiFetch<Category[]>('/categories?include_inactive=true'),
          apiFetch<TrackedItem[]>('/tracked-items?include_inactive=true'),
          apiFetch<string[]>('/transactions/merchants'),
        ]);
        if (cancelled) return;
        const visibleAccounts = user?.role === 'reimbursement'
          ? accts.filter((a) => assignedAccountIds.includes(a.id))
          : accts;
        setAccounts(visibleAccounts); setCategories(cats); setTrackedItems(items);
        setMerchantSuggestions(merchants);
        if (id) {
          const tx = await apiFetch<Transaction>(`/transactions/${id}`);
          if (cancelled) return;
          setSavedTx(tx);
          setType(tx.type); setDate(toDatetimeLocal(tx.date));
          setAccountId(tx.account_id); setTransferTo(tx.transfer_to ?? '');
          setCategoryId(tx.category_id ?? ''); setAmount(tx.amount);
          setNote(tx.note ?? ''); setMerchant(tx.merchant ?? ''); setFee(tx.fee);
          setParentTxId(tx.parent_transaction_id);
          setPaymentTransactionId(tx.payment_transaction_id);
          setTrackedItemId(tx.tracked_item_id ?? '');
          setRefillQuantity(tx.refill_quantity != null ? String(tx.refill_quantity) : '');
          setRemainingQtyBeforeRefill(
            tx.remaining_qty_before_refill != null ? String(tx.remaining_qty_before_refill) : ''
          );
        } else {
          if (lockedAssignedAccountId && accts.some((account) => account.id === lockedAssignedAccountId)) {
            setAccountId(lockedAssignedAccountId);
          } else if (presetAccountId && accts.some((account) => account.id === presetAccountId)) {
            setAccountId(presetAccountId);
          }
          if (presetDate) {
            setDate(presetDate);
          }
          const presetTrackedItem = presetTrackedItemId
            ? items.find((item) => item.id === presetTrackedItemId) ?? null
            : null;
          if (presetTrackedItem) {
            setType('expense');
            setCategoryId(presetTrackedItem.category_id);
            setTrackedItemId(presetTrackedItem.id);
          } else if (presetCategoryId && cats.some((category) => category.id === presetCategoryId)) {
            setType('expense');
            setCategoryId(presetCategoryId);
          }
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat transaksi');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [id, lockedAssignedAccountId, presetAccountId, presetCategoryId, presetDate, presetTrackedItemId, assignedAccountIds, user?.role]);

  useEffect(() => {
    if (!merchantOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (!merchantRootRef.current?.contains(event.target as Node)) {
        setMerchantOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMerchantOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [merchantOpen]);

  const filteredMerchantSuggestions = useMemo(() => {
    const query = merchant.trim().toLowerCase();
    const base = query
      ? merchantSuggestions.filter((m) => m.toLowerCase().includes(query))
      : merchantSuggestions;
    return base.filter((m) => m !== merchant).slice(0, 8);
  }, [merchant, merchantSuggestions]);

  function handleTypeChange(t: TransactionType) {
    setType(t); setCategoryId('');
    if (t !== 'transfer') { setTransferTo(''); setFee(null); }
    if (t !== 'expense') {
      setTrackedItemId('');
      setRefillQuantity('');
      setRemainingQtyBeforeRefill('');
    }
  }

  function handleAccountSelect(nextAccountId: string) {
    setAccountId(nextAccountId);
    if (isEdit) return;
    const nextAccount = accounts.find((account) => account.id === nextAccountId) ?? null;
    if (type === 'transfer' && nextAccount?.type === 'credit_card') {
      setType('expense');
      setTransferTo('');
      setFee(null);
      setNotice('Kartu kredit tidak bisa jadi sumber transfer, jadi jenisnya diubah ke pengeluaran.');
      window.setTimeout(() => setActiveLookup('category'), 0);
      return;
    }
    if (type === 'transfer') {
      window.setTimeout(() => setActiveLookup('transferTo'), 0);
      return;
    }
    window.setTimeout(() => setActiveLookup('category'), 0);
  }

  function handleCategorySelect(nextCategoryId: string) {
    const selectedTrackedItem = trackedItems.find((item) => item.id === trackedItemId) ?? null;
    if (selectedTrackedItem && selectedTrackedItem.category_id !== nextCategoryId) {
      setTrackedItemId('');
      setRefillQuantity('');
      setRemainingQtyBeforeRefill('');
    }
    setCategoryId(nextCategoryId);
    if (!isEdit) {
      setActiveLookup(null);
      setActiveCalculator('amount');
    }
  }

  const pickableAccounts = accounts.filter((a) =>
    a.visible === 1 || accounts.some((c) => c.parent_id === a.id && c.visible === 1)
  );

  const sourceAccount = accounts.find((account) => account.id === accountId) ?? null;
  const transferLike = transferTo !== '';
  const displayType: TransactionType = transferLike ? 'transfer' : type;
  const returnOfId      = savedTx?.return_of_transaction_id ?? null;
  const returnedById    = savedTx?.returned_by_transaction_id ?? null;
  const returnLocked    = returnOfId !== null || returnedById !== null;
  const canReturn       = savedTx !== null && !returnLocked && parentTxId === null && user?.role !== 'reimbursement';
  const busy            = saving || deleting || returning;
  const categoryLocked  = isEdit && (transferLike || parentTxId !== null || returnLocked);
  const showTransferTo  = displayType === 'transfer';
  const showFee         = displayType === 'transfer' && (!isEdit || fee !== null);
  const categoryItems   = categories.filter((c) => c.type === type);
  const trackedItemOptions = trackedItems.filter(
    (item) => item.category_id === categoryId && (item.is_active === 1 || item.id === trackedItemId)
  );
  const installmentBase = recurringTotal > 0 ? Math.floor(amount / recurringTotal) : 0;

  const accountName  = (v: string) => accounts.find((a) => a.id === v)?.name ?? '';
  const categoryName = (v: string) => categories.find((c) => c.id === v)?.name ?? '';
  const hasAmount = amount !== 0;
  const transferTypeOptions = !isEdit && sourceAccount?.type === 'credit_card'
    ? TRANSACTION_TYPES.filter((transactionType) => transactionType !== 'transfer')
    : TRANSACTION_TYPES;

  function resetForContinue() {
    setAmount(0);
    setNote('');
    setMerchant('');
    setCategoryId('');
    setTrackedItemId('');
    setRefillQuantity('');
    setRemainingQtyBeforeRefill('');
    if (presetDate !== null) {
      setDate(date);
    }
    if (presetAccountId !== null) {
      setAccountId(accountId || presetAccountId);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!isEdit) {
      if (!accountId) { setError(type === 'transfer' ? 'Pilih akun asal' : 'Pilih akun'); return; }
      if (type === 'transfer') {
        if (sourceAccount?.type === 'credit_card') { setError('Kartu kredit tidak bisa jadi sumber transfer'); return; }
        if (!transferTo) { setError('Pilih akun tujuan'); return; }
        if (transferTo === accountId) { setError('Akun asal dan tujuan harus berbeda'); return; }
      } else if (!categoryId) { setError('Pilih kategori'); return; }
    }
    if (amount === 0) { setError('Masukkan jumlah'); return; }
    if (type === 'expense' && trackedItemId && !refillQuantity) {
      setError('Masukkan jumlah isi ulang'); return;
    }
    if (!isEdit && trackedItemId && recurringEnabled) {
      setError('Isi ulang barang pantau tidak tersedia untuk transaksi berulang'); return;
    }
    if (!isEdit && recurringEnabled && recurringMode === 'installment' && Math.abs(amount) < recurringTotal) {
      setError(`Jumlah minimal ${recurringTotal} untuk cicilan`); return;
    }
    setSaving(true);
    try {
      if (isEdit) {
        const body: Record<string, unknown> = { date: fromDatetimeLocal(date), amount, note, merchant: merchant || null };
        if (!categoryLocked) body.category_id = categoryId;
        if (displayType !== 'transfer' && type === 'expense' && returnOfId === null) {
          body.tracked_item_id = trackedItemId || null;
          if (trackedItemId) {
            body.refill_quantity = Number(refillQuantity);
            body.remaining_qty_before_refill = remainingQtyBeforeRefill ? Number(remainingQtyBeforeRefill) : null;
          }
        }
        await apiFetch(`/transactions/${id}`, { method: 'PUT', body: JSON.stringify(body) });
      } else {
        const body: TransactionInput = {
          date: fromDatetimeLocal(date), account_id: accountId,
          amount, note: note || undefined, merchant: merchant || undefined, type,
        };
        if (type === 'transfer') {
          body.transfer_to = transferTo;
          if (fee !== null) body.fee = fee;
        } else {
          body.category_id = categoryId;
          if (trackedItemId) {
            body.tracked_item_id = trackedItemId;
            body.refill_quantity = Number(refillQuantity);
            body.remaining_qty_before_refill = remainingQtyBeforeRefill ? Number(remainingQtyBeforeRefill) : null;
          }
        }
        if (recurringEnabled) body.recurring = { mode: recurringMode, total: recurringTotal };
        await apiFetch('/transactions', { method: 'POST', body: JSON.stringify(body) });
      }
      if (continueMode && !isEdit) {
        const nextSearchParams = new URLSearchParams();
        if (presetDate) {
          nextSearchParams.set('date', date);
        }
        if (presetAccountId) {
          nextSearchParams.set('account_id', accountId || presetAccountId);
        }
        setNotice(`Tersimpan di ${accountName(accountId || presetAccountId || '')}: Rp ${Math.abs(amount).toLocaleString('id-ID')}`);
        resetForContinue();
        navigate(`/transactions/new?${nextSearchParams.toString()}`, { replace: true });
        return;
      }
      navigate(backTo);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan transaksi');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!isEdit || !id) return;

    setError(null);
    setDeleting(true);
    try {
      await apiFetch(`/transactions/${id}`, { method: 'DELETE' });
      navigate(backTo);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menghapus transaksi');
      setDeleting(false);
    }
  }

  // The form stays mounted when only the id changes, so hide the old row while the linked one loads.
  function openLinked(linkedId: string | null) {
    setLoading(true);
    navigate(`/transactions/${linkedId}/edit`, { state: { backTo } });
  }

  function openReturn() {
    if (!savedTx) return;
    // A future instalment cannot be returned before it happens.
    setReturnDate(toDatetimeLocal(Math.max(savedTx.date, Math.floor(Date.now() / 1000))));
    setError(null);
    setReturnOpen(true);
  }

  async function handleReturn(e: FormEvent) {
    e.preventDefault();
    if (!id) return;

    setReturning(true);
    try {
      await apiFetch(`/transactions/${id}/return`, {
        method: 'POST',
        body: JSON.stringify({ date: fromDatetimeLocal(returnDate) }),
      });
      navigate(backTo);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan retur');
      setReturnOpen(false);
      setReturning(false);
    }
  }

  function returnSummary(tx: Transaction): string {
    const total = fmt.format(tx.amount);
    if (tx.transfer_to !== null) {
      const feeText = tx.fee ? `, termasuk biaya ${fmt.format(tx.fee)}` : '';
      return `${total} dikembalikan dari ${accountName(tx.transfer_to)} ke ${accountName(tx.account_id)}${feeText}.`;
    }
    return tx.type === 'income'
      ? `${total} ditarik lagi dari ${accountName(tx.account_id)}.`
      : `${total} dikembalikan ke ${accountName(tx.account_id)}.`;
  }

  if (loading) return <p className="p-10 text-center text-muted">Memuat…</p>;

  return (
    <PageContainer wide>

      <PageHeader title={isEdit ? 'Ubah Transaksi' : 'Tambah Transaksi'} backTo={backTo} />

      <form onSubmit={handleSubmit} className="mx-auto w-full max-w-xl">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

          {/* ── Error ────────────────────────────────────────────── */}
          {notice && !error && (
            <div role="status" className="rounded-xl bg-income-soft px-3.5 py-2.5 text-sm font-medium text-income">
              {notice}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">
              {error}
            </div>
          )}

          {/* ── Type segmented ───────────────────────────────────── */}
          {!isEdit ? (
            <div role="group" aria-label="Jenis transaksi" className="flex gap-1 rounded-full border border-line bg-surface-2 p-1">
              {transferTypeOptions.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={type === t}
                  onClick={() => handleTypeChange(t)}
                  className={`min-h-10 flex-1 cursor-pointer rounded-full px-3 text-sm font-bold transition-colors ${type === t ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}
                >
                  {TYPE_LABEL[t]}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-sm font-semibold text-muted">
              <span>Jenis: <span className="font-bold text-ink">{TYPE_LABEL[displayType]}</span></span>
              {savedTx && <ReturnBadge transaction={savedTx} />}
            </div>
          )}

          {returnLocked && (
            <div className="flex flex-col items-start gap-2 rounded-xl border border-line bg-surface px-3.5 py-3">
              <p className="text-sm text-muted">
                {returnOfId
                  ? 'Ini retur dari transaksi lain. Jumlah dan kategorinya mengikuti transaksi asli.'
                  : 'Transaksi ini sudah diretur. Hapus returnya dulu untuk mengubah jumlah atau kategori.'}
              </p>
              <button
                type="button"
                onClick={() => openLinked(returnOfId ?? returnedById)}
                className="min-h-11 cursor-pointer text-sm font-bold text-accent hover:underline"
              >
                {returnOfId ? 'Lihat transaksi asli' : 'Lihat retur'}
              </button>
            </div>
          )}

          {/* ── Date ─────────────────────────────────────────────── */}
          <FieldRow icon={<CalendarIcon />} label="Tanggal">
            <input
              type="datetime-local"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              style={{
                width: '100%', background: 'none', border: 'none', padding: 0,
                fontSize: 13, fontWeight: 600, color: 'var(--ink)', fontFamily: 'inherit',
                outline: 'none',
              }}
            />
          </FieldRow>

          {/* ── Account ──────────────────────────────────────────── */}
          <FieldRow icon={<WalletIcon />} label={<RequiredLabel text={displayType === 'transfer' ? 'Dari' : 'Akun'} />}>
            {isEdit || lockedAssignedAccountId ? (
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{accountName(accountId)}</span>
            ) : (
              <button type="button" onClick={() => setActiveLookup('account')} style={{
                width: '100%', background: 'none', border: 'none', padding: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                cursor: 'pointer', fontFamily: 'inherit',
              }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: accountId ? 'var(--ink)' : 'var(--muted)' }}>
                  {accountId ? accountName(accountId) : 'Pilih akun'}
                </span>
                <span style={{ color: 'var(--muted)' }}><ChevronRightIcon size={16} strokeWidth={2} /></span>
              </button>
            )}
          </FieldRow>

          {/* ── Transfer To ──────────────────────────────────────── */}
          {showTransferTo && (
            <FieldRow icon={<WalletIcon />} label={<RequiredLabel text="Ke" />}>
              {isEdit ? (
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{accountName(transferTo)}</span>
              ) : (
                <button type="button" onClick={() => setActiveLookup('transferTo')} style={{
                  width: '100%', background: 'none', border: 'none', padding: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  cursor: 'pointer', fontFamily: 'inherit',
                }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: transferTo ? 'var(--ink)' : 'var(--muted)' }}>
                    {transferTo ? accountName(transferTo) : 'Pilih akun'}
                  </span>
                  <span style={{ color: 'var(--muted)' }}><ChevronRightIcon size={16} strokeWidth={2} /></span>
                </button>
              )}
            </FieldRow>
          )}

          {/* ── Category ─────────────────────────────────────────── */}
          {displayType !== 'transfer' && (
            <FieldRow icon={<TagIcon />} label={<RequiredLabel text="Kategori" />}>
              {categoryLocked ? (
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{categoryName(categoryId)}</span>
              ) : (
                <button type="button" onClick={() => setActiveLookup('category')} style={{
                  width: '100%', background: 'none', border: 'none', padding: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  cursor: 'pointer', fontFamily: 'inherit',
                }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: categoryId ? 'var(--ink)' : 'var(--muted)' }}>
                    {categoryId ? categoryName(categoryId) : 'Pilih kategori'}
                  </span>
                  <span style={{ color: 'var(--muted)' }}><ChevronRightIcon size={16} strokeWidth={2} /></span>
                </button>
              )}
            </FieldRow>
          )}

          {paymentTransactionId && (
            <FieldRow icon={<WalletIcon />} label="Dibayar oleh">
              <button
                type="button"
                onClick={() => openLinked(paymentTransactionId)}
                style={{
                  padding: 0,
                  border: 'none',
                  background: 'none',
                  color: 'var(--accent)',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                {paymentTransactionId}
              </button>
            </FieldRow>
          )}

          {/* ── Amount hero ──────────────────────────────────────── */}
          <button type="button" disabled={returnLocked} onClick={() => setActiveCalculator('amount')} style={{
            background: 'var(--surface)', border: `1.5px solid ${hasAmount && !returnLocked ? 'var(--accent)' : 'var(--line)'}`,
            borderRadius: 16, padding: '15px 17px', cursor: returnLocked ? 'default' : 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            boxShadow: hasAmount && !returnLocked ? '0 4px 16px -6px var(--accent)' : 'none',
            transition: 'all .15s',
          }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Rp</span>
              <span style={{
                fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em',
                color: hasAmount ? 'var(--ink)' : 'var(--muted)',
              }}>
                {hasAmount ? new Intl.NumberFormat('id-ID').format(amount) : '0'}
              </span>
            </div>
            {!returnLocked && <span style={{ color: 'var(--muted)' }}><CalcIcon /></span>}
          </button>

          {/* ── Use full balance (transfer) ────────────────────────── */}
          {!isEdit && displayType === 'transfer' && sourceAccount && sourceAccount.balance > 0 && (
            <button type="button" onClick={() => setAmount(sourceAccount.balance)} style={{
              alignSelf: 'flex-start', background: 'none', border: 'none', padding: 0,
              fontSize: 12.5, fontWeight: 700, color: 'var(--accent)', cursor: 'pointer',
              fontFamily: 'inherit',
            }}>
              Use full balance · {fmt.format(sourceAccount.balance)}
            </button>
          )}

          {/* ── Transfer fee ─────────────────────────────────────── */}
          {showFee && (
            <FieldRow icon={<CalcIcon />} label="Biaya">
              {isEdit ? (
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{fmt.format(fee ?? 0)}</span>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <button type="button" onClick={() => setActiveCalculator('fee')} style={{
                    background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit',
                  }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: fee !== null ? 'var(--ink)' : 'var(--muted)' }}>
                      {fee !== null ? fmt.format(fee) : 'No fee'}
                    </span>
                  </button>
                  {fee !== null && (
                    <button type="button" onClick={() => setFee(null)} style={{
                      background: 'none', border: 'none', fontSize: 11.5, fontWeight: 600,
                      color: 'var(--muted)', cursor: 'pointer', fontFamily: 'inherit',
                    }}>
                      Clear
                    </button>
                  )}
                </div>
              )}
            </FieldRow>
          )}

          {/* ── Note ─────────────────────────────────────────────── */}
          <FieldRow icon={<NoteIcon />} label="Catatan">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Opsional"
              rows={2}
              style={{
                width: '100%', background: 'none', border: 'none', padding: 0,
                fontSize: 13, fontWeight: 500, color: 'var(--ink)', fontFamily: 'inherit',
                outline: 'none', resize: 'vertical', lineHeight: 1.4,
              }}
            />
          </FieldRow>

          {/* ── Merchant ─────────────────────────────────────────── */}
          <FieldRow icon={<StoreIcon />} label="Merchant">
            <div ref={merchantRootRef} style={{ position: 'relative' }}>
              <input
                value={merchant}
                onChange={(e) => { setMerchant(e.target.value); setMerchantOpen(true); }}
                onFocus={() => setMerchantOpen(true)}
                placeholder="Opsional"
                maxLength={200}
                autoComplete="off"
                role="combobox"
                aria-expanded={merchantOpen && filteredMerchantSuggestions.length > 0}
                style={{
                  width: '100%', background: 'none', border: 'none', padding: 0,
                  fontSize: 13, fontWeight: 500, color: 'var(--ink)', fontFamily: 'inherit',
                  outline: 'none',
                }}
              />
              {merchantOpen && filteredMerchantSuggestions.length > 0 && (
                <div
                  role="listbox"
                  style={{
                    position: 'absolute',
                    left: -14,
                    right: -14,
                    top: 'calc(100% + 12px)',
                    zIndex: 30,
                    borderRadius: 22,
                    border: '1px solid var(--line)',
                    background: 'color-mix(in srgb, var(--surface) 92%, white)',
                    boxShadow: '0 24px 44px -24px rgba(16,18,32,.28)',
                    padding: 8,
                    backdropFilter: 'blur(12px)',
                    WebkitBackdropFilter: 'blur(12px)',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
                    {filteredMerchantSuggestions.map((m) => (
                      <button
                        key={m}
                        type="button"
                        role="option"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setMerchant(m); setMerchantOpen(false); }}
                        style={{
                          width: '100%',
                          border: '1px solid transparent',
                          borderRadius: 16,
                          padding: '11px 12px',
                          background: 'transparent',
                          color: 'var(--ink)',
                          textAlign: 'left',
                          fontFamily: 'inherit',
                          cursor: 'pointer',
                          transition: 'background .15s, border-color .15s, color .15s',
                        }}
                      >
                        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700 }}>{m}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </FieldRow>

          {displayType === 'expense' && returnOfId === null && (
            <>
              <FieldRow icon={<TagIcon />} label="Barang pantau">
                <StyledSelect
                  value={trackedItemId}
                  onChange={setTrackedItemId}
                  placeholder={categoryId ? 'Barang pantau (opsional)' : 'Pilih kategori dulu'}
                  disabled={!categoryId || recurringEnabled}
                  options={[
                    { value: '', label: 'Tidak ada', hint: 'Jangan catat riwayat isi ulang' },
                    ...trackedItemOptions.map((item) => ({
                      value: item.id,
                      label: item.name,
                      hint: `${item.category_name} · ${item.unit}`,
                    })),
                  ]}
                />
              </FieldRow>

              {trackedItemId && (
                <>
                  <FieldRow icon={<CalcIcon />} label="Jml isi ulang">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={refillQuantity}
                      onChange={(e) => setRefillQuantity(e.target.value)}
                      required
                      style={{
                        width: '100%', background: 'none', border: 'none', padding: 0,
                        fontSize: 13, fontWeight: 600, color: 'var(--ink)', fontFamily: 'inherit',
                        outline: 'none',
                      }}
                    />
                  </FieldRow>

                  <FieldRow icon={<CalcIcon />} label="Sisa">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={remainingQtyBeforeRefill}
                      onChange={(e) => setRemainingQtyBeforeRefill(e.target.value)}
                      placeholder="Opsional, untuk perkiraan lebih akurat"
                      style={{
                        width: '100%', background: 'none', border: 'none', padding: 0,
                        fontSize: 13, fontWeight: 600, color: 'var(--ink)', fontFamily: 'inherit',
                        outline: 'none',
                      }}
                    />
                  </FieldRow>
                </>
              )}
            </>
          )}

          {/* ── Recurring ────────────────────────────────────────── */}
          {!isEdit && (
            <div style={{
              background: 'var(--surface)', border: '1px solid var(--line)',
              borderRadius: 18, overflow: 'hidden',
            }}>
              {/* Toggle row */}
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '13px 16px',
                borderBottom: recurringEnabled ? '1px solid var(--line)' : 'none',
              }}>
                <div>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
                    Berulang / Cicilan
                  </p>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                    Ulangi atau pecah transaksi ini
                  </p>
                </div>
                <ToggleSwitch checked={recurringEnabled} onChange={setRecurringEnabled} />
              </div>

              {recurringEnabled && (
                <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* Mode picker */}
                  <div role="group" aria-label="Mode" className="flex gap-1 rounded-full border border-line bg-surface-2 p-1">
                    {RECURRING_MODES.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={recurringMode === mode}
                        onClick={() => setRecurringMode(mode)}
                        className={`min-h-10 flex-1 cursor-pointer rounded-full px-3 text-sm font-bold transition-colors ${recurringMode === mode ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}
                      >
                        {MODE_LABEL[mode]}
                      </button>
                    ))}
                  </div>

                  {/* Count picker */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 7 }}>
                    {INSTALLMENT_OPTIONS.map((n) => {
                      const active = recurringTotal === n && !customTotal;
                      return (
                        <button
                          key={n}
                          type="button"
                          aria-pressed={active}
                          onClick={() => { setRecurringTotal(n); setCustomTotal(''); }}
                          className={`min-h-11 cursor-pointer rounded-xl border text-sm font-bold transition-colors ${active ? 'border-brand bg-brand text-white' : 'border-line bg-surface-2 text-ink hover:border-accent'}`}
                        >
                          {n}×
                        </button>
                      );
                    })}
                    <input type="number" min={2} max={60} placeholder="Lainnya"
                      value={customTotal}
                      onChange={(e) => {
                        setCustomTotal(e.target.value);
                        const n = Number(e.target.value);
                        if (n >= 2 && n <= 60) setRecurringTotal(n);
                      }}
                      style={{
                        border: '1px solid var(--line)', borderRadius: 12,
                        padding: '9px 6px', textAlign: 'center', fontSize: 13,
                        background: 'var(--surface)', color: 'var(--ink)',
                        fontFamily: 'inherit', outline: 'none',
                      }}
                    />
                  </div>

                  <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
                    {recurringMode === 'recurring'
                      ? `Repeats ${fmt.format(amount)} every month for ${recurringTotal} months.`
                      : `Splits ${fmt.format(amount)} into ${recurringTotal}× of ${fmt.format(installmentBase)}.`}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── Save / Cancel ─────────────────────────────────────── */}
          <div className="flex flex-col gap-3 pt-1 sm:flex-row-reverse">
            <Button type="submit" block disabled={busy}>
              {saving ? 'Menyimpan…' : isEdit ? 'Simpan perubahan' : continueMode ? 'Lanjut' : 'Tambah transaksi'}
            </Button>
            <Button variant="secondary" block disabled={busy} onClick={() => navigate(backTo)}>
              Batal
            </Button>
          </div>

          {canReturn && (
            <Button variant="secondary" block disabled={busy} onClick={openReturn}>
              Retur transaksi
            </Button>
          )}

          {isEdit && (
            <Button variant="danger" block disabled={busy} onClick={() => setDeleteOpen(true)}>
              {deleting ? 'Menghapus…' : 'Hapus transaksi'}
            </Button>
          )}

        </div>
      </form>

      {/* ── Lookup overlays ──────────────────────────────────────── */}
      {activeLookup === 'account' && (
        <TileLookup items={pickableAccounts} value={accountId} onSelect={handleAccountSelect}
          onClose={() => setActiveLookup(null)} allowParentSelection
          parentSelectable={(a) => a.visible === 1} groupBy={(a) => accountGroup(a.type)} icon={(a) => <AccountBadge name={a.name} type={a.type} icon={a.icon} />}
          title={type === 'transfer' ? 'Akun asal' : 'Akun'} />
      )}
      {activeLookup === 'transferTo' && (
        <TileLookup items={pickableAccounts} value={transferTo} onSelect={setTransferTo}
          onClose={() => setActiveLookup(null)} allowParentSelection
          parentSelectable={(a) => a.visible === 1} groupBy={(a) => accountGroup(a.type)} icon={(a) => <AccountBadge name={a.name} type={a.type} icon={a.icon} />}
          title="Akun tujuan" />
      )}
      {activeLookup === 'category' && (
        <TileLookup items={categoryItems} value={categoryId} onSelect={handleCategorySelect}
          onClose={() => setActiveLookup(null)} allowParentSelection={false} inlineChildren icon={(c) => <CategoryBadge name={c.name} icon={c.icon} parentName={categoryItems.find((p) => p.id === c.parent_id)?.name} />}
          title="Kategori" />
      )}

      {/* ── Calculator overlays ──────────────────────────────────── */}
      {activeCalculator === 'amount' && (
        <Calculator initialValue={amount || undefined}
          onConfirm={(v) => { setAmount(v); setActiveCalculator(null); }}
          onClose={() => setActiveCalculator(null)} />
      )}
      {activeCalculator === 'fee' && (
        <Calculator initialValue={fee ?? undefined}
          onConfirm={(v) => { setFee(v); setActiveCalculator(null); }}
          onClose={() => setActiveCalculator(null)} />
      )}

      {returnOpen && savedTx && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Retur transaksi"
          className="fixed inset-0 z-30 flex items-center justify-center bg-ink/30 p-4"
          onClick={() => { if (!returning) setReturnOpen(false); }}
          onKeyDown={(e) => { if (e.key === 'Escape' && !returning) setReturnOpen(false); }}
        >
          <form
            onSubmit={handleReturn}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]"
          >
            <h2 className="text-lg font-extrabold text-ink">Retur transaksi</h2>
            <p className="mt-2 text-sm text-muted">
              {returnSummary(savedTx)} Transaksi aslinya tetap ada di riwayat.
            </p>

            <div className="mt-4">
              <Field label="Tanggal retur" htmlFor="return-date" hint="Retur mengurangi total di bulan tanggal ini.">
                <input
                  id="return-date"
                  type="datetime-local"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  required
                  autoFocus
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row-reverse">
              <Button type="submit" block disabled={returning}>
                {returning ? 'Menyimpan…' : 'Retur'}
              </Button>
              <Button variant="secondary" block disabled={returning} onClick={() => setReturnOpen(false)}>
                Batal
              </Button>
            </div>
          </form>
        </div>
      )}

      {deleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.32)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 30,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 420,
              borderRadius: 24,
              border: '1px solid var(--line)',
              background: 'var(--surface)',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.18)',
              padding: 20,
            }}
          >
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--ink)' }}>
              Hapus transaksi
            </h2>
            <p style={{ margin: '10px 0 0', fontSize: 13, lineHeight: 1.5, color: 'var(--muted)' }}>
              Transaksi ini akan dihapus dari catatan aktif, dan saldo akun serta ringkasan bulanan diperbarui otomatis.
              {returnedById && ' Returnya ikut terhapus.'}
              {!returnOfId && accounts.find((item) => item.id === transferTo)?.type === 'credit_card'
                && ' Transaksi kartu yang dilunasi pembayaran ini jadi belum lunas lagi.'}
              {returnOfId && ' Transaksi aslinya berlaku lagi.'}
            </p>
            <p style={{ margin: '10px 0 0', fontSize: 13, lineHeight: 1.5, color: 'var(--muted)' }}>
              Tindakan ini hanya bisa dipulihkan lewat database, tidak dari aplikasi.
            </p>

            <div className="mt-5 flex gap-3">
              <Button
                variant="secondary"
                block
                onClick={() => {
                  if (deleting) return;
                  setDeleteOpen(false);
                }}
              >
                Batal
              </Button>
              <Button variant="danger" block disabled={deleting} onClick={handleDelete}>
                {deleting ? 'Menghapus…' : 'Hapus'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
}

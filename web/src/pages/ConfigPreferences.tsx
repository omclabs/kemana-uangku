import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiFetch } from '../lib/api';
import type { Config as ConfigType } from '../lib/types';
import { WEB_BUILD } from '../lib/version';
import PageContainer from '../components/PageContainer';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import Field from '../components/Field';
import { inputClass } from '../components/fieldClass';

export default function ConfigPreferences() {
  const [currency, setCurrency] = useState('');
  const [timezone, setTimezone] = useState('');
  const [version, setVersion] = useState('');
  const [apiBuildVersion, setApiBuildVersion] = useState('dev');
  const [apiCommitSha, setApiCommitSha] = useState('dev');
  const [apiDeployedAt, setApiDeployedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiFetch<ConfigType>('/config')
      .then((config) => {
        if (cancelled) return;
        setCurrency(config.currency);
        setTimezone(config.default_timezone);
        setVersion(config.version);
        setApiBuildVersion(config.api_build?.version ?? 'dev');
        setApiCommitSha(config.api_build?.commit_sha ?? 'dev');
        setApiDeployedAt(config.api_build?.deployed_at ?? null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Gagal memuat pengaturan');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      await apiFetch<ConfigType>('/config', {
        method: 'PUT',
        body: JSON.stringify({ currency, default_timezone: timezone }),
      });
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan pengaturan');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="p-10 text-center text-muted">Memuat…</p>;
  }

  return (
    <PageContainer wide>
      <PageHeader
        title="Pengaturan Umum"
        backTo="/config"
        info="Preferensi mata uang dan zona waktu bawaan."
      />

      <div className="mx-auto w-full max-w-xl">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <Field label="Mata uang" htmlFor="currency" hint="Kode mata uang, contoh: IDR.">
            <input id="currency" className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value)} required />
          </Field>

          <Field label="Zona waktu" htmlFor="timezone" hint="Nama zona waktu IANA, contoh: Asia/Jakarta.">
            <input id="timezone" className={inputClass} value={timezone} onChange={(e) => setTimezone(e.target.value)} required />
          </Field>

          {error && (
            <div role="alert" className="rounded-xl bg-expense-soft px-3.5 py-2.5 text-sm font-medium text-expense">{error}</div>
          )}
          {saved && (
            <div role="status" className="rounded-xl bg-income-soft px-3.5 py-2.5 text-sm font-semibold text-income">Tersimpan.</div>
          )}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row-reverse">
            <Button type="submit" block disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </Button>
            <Button variant="secondary" block onClick={() => window.history.back()}>
              Batal
            </Button>
          </div>
        </form>

        <div className="mt-5 space-y-0.5 text-xs font-medium text-muted">
          <p>Versi skema: {version}</p>
          <p>
            Build web: {WEB_BUILD.version} ({WEB_BUILD.commitSha})
            {WEB_BUILD.builtAt ? ` · ${WEB_BUILD.builtAt}` : ''}
          </p>
          <p>
            Build API: {apiBuildVersion} ({apiCommitSha})
            {apiDeployedAt ? ` · ${apiDeployedAt}` : ''}
          </p>
        </div>
      </div>
    </PageContainer>
  );
}

import { useEffect, useState } from 'react';
import { api, assetUrl } from '../api';
import { useAuth } from '../auth';
import { ErrorBox, Field, Loading, PageHead, Segmented, useFetch, useToast } from '../ui';

export default function InvoiceSettings() {
  const toast = useToast();
  const { reloadInfo } = useAuth();
  const { data, loading, error, reload } = useFetch(() => api.get('/settings'), []);
  const [tab, setTab] = useState('company');
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [logoKey, setLogoKey] = useState(0);
  useEffect(() => { if (data) setF({ ...data.settings, wa_enabled: data.settings.wa_enabled === 'true' }); }, [data]);
  if (loading && !f) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!f) return null;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function save() {
    setBusy(true);
    try {
      await api.put('/settings', { ...f, wa_enabled: String(f.wa_enabled) });
      toast.success('Settings saved'); reload(); reloadInfo();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }
  async function uploadLogo(e) {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    const fd = new FormData(); fd.append('logo', file);
    try { await api.upload('/settings/logo', fd); setLogoKey((k) => k + 1); toast.success('Logo updated'); } catch (er) { toast.error(er.message); }
  }
  async function resetLogo() { try { await api.del('/settings/logo'); setLogoKey((k) => k + 1); toast.success('Default logo restored'); } catch (er) { toast.error(er.message); } }

  return (
    <>
      <PageHead title="Invoice & WhatsApp" subtitle="Invoice template, numbering and WhatsApp delivery">
        <button className="btn btn-primary btn-sm" onClick={save} disabled={busy}>{busy ? 'Saving...' : 'Save settings'}</button>
      </PageHead>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'company', label: 'Company & logo' }, { value: 'invoice', label: 'Invoice' }, { value: 'whatsapp', label: 'WhatsApp' }]} />

      {tab === 'company' && (
        <div className="card">
          <div className="logo-box"><img key={logoKey} src={`${assetUrl('/api/branding/logo')}?v=${logoKey}`} alt="Logo" />
            <div className="btn-row"><label className="btn btn-ghost btn-sm">Upload logo<input type="file" accept="image/png,image/jpeg" hidden onChange={uploadLogo} /></label><button className="btn btn-ghost btn-sm" onClick={resetLogo}>Use default</button></div>
            <span className="muted-text">PNG or JPG, wide logos look best (about 4:1).</span></div>
          <div className="form-grid">
            <Field label="Company name" full><input value={f.company_name} onChange={set('company_name')} /></Field>
            <Field label="Address" full><input value={f.company_address} onChange={set('company_address')} /></Field>
            <Field label="Phone"><input value={f.company_phone} onChange={set('company_phone')} /></Field>
            <Field label="Email"><input value={f.company_email} onChange={set('company_email')} /></Field>
            <Field label="Website"><input value={f.company_web} onChange={set('company_web')} /></Field>
          </div>
        </div>
      )}

      {tab === 'invoice' && (
        <div className="card">
          <div className="form-grid">
            <Field label="Invoice prefix" hint="Invoices look like TS-2026-01"><input value={f.invoice_prefix} onChange={set('invoice_prefix')} /></Field>
            <Field label="Order number prefix" hint="Orders look like TS-10025"><input value={f.order_prefix} onChange={set('order_prefix')} /></Field>
            <Field label="First order number" hint="Used only until the first order exists"><input type="number" value={f.order_start} onChange={set('order_start')} /></Field>
            <Field label="Tax label"><input value={f.tax_label} onChange={set('tax_label')} /></Field>
            <Field label="Tax / GST (%)" hint="Added on every new order. 0 = no tax"><input type="number" step="0.1" min="0" max="100" value={f.tax_percent} onChange={set('tax_percent')} /></Field>
            <Field label="Bank name"><input value={f.bank_name} onChange={set('bank_name')} /></Field>
            <Field label="Account title"><input value={f.account_title} onChange={set('account_title')} /></Field>
            <Field label="Account / IBAN"><input value={f.iban} onChange={set('iban')} /></Field>
            <Field label="EasyPaisa / JazzCash line" full><input value={f.wallet} onChange={set('wallet')} /></Field>
            <Field label="Terms & conditions" hint="One per line" full><textarea rows={4} value={f.terms} onChange={set('terms')} /></Field>
            <Field label="Footer message" full><input value={f.footer} onChange={set('footer')} /></Field>
            <Field label="Signature label"><input value={f.signature_label} onChange={set('signature_label')} /></Field>
          </div>
          <p className="muted-text">Tax changes apply to new orders only. Invoice text and bank details apply to every invoice PDF immediately (including old ones when downloaded again).</p>
        </div>
      )}

      {tab === 'whatsapp' && (
        <div className="card">
          <label className="check"><input type="checkbox" checked={f.wa_enabled} onChange={(e) => setF({ ...f, wa_enabled: e.target.checked })} /> Send invoices automatically through the WhatsApp Business Cloud API</label>
          <div className="alert info">Without the API, "Send on WhatsApp" opens WhatsApp with the message ready, and the user attaches the downloaded PDF. For automatic PDF sending you need a Meta WhatsApp Business account (phone number ID + access token).</div>
          <div className="form-grid">
            <Field label="Phone number ID"><input value={f.wa_phone_number_id} onChange={set('wa_phone_number_id')} /></Field>
            <Field label="Access token" hint={f.wa_access_token_set ? 'A token is saved. Leave blank to keep it.' : 'From your Meta app (use a permanent system-user token)'}><input type="password" autoComplete="off" value={f.wa_access_token} onChange={set('wa_access_token')} placeholder={f.wa_access_token_set ? '••••••••••' : ''} /></Field>
            <Field label="API version"><input value={f.wa_api_version} onChange={set('wa_api_version')} /></Field>
            <Field label="Default country code" hint="03XX numbers become 92 3XX"><input value={f.wa_country_code} onChange={set('wa_country_code')} /></Field>
            <Field label="Approved template name (optional)" hint="Needed to message shopkeepers who have not written to you in the last 24 hours. Template: document header + body with 2 variables {{1}} order no, {{2}} total"><input value={f.wa_template_name} onChange={set('wa_template_name')} /></Field>
            <Field label="Template language"><input value={f.wa_template_lang} onChange={set('wa_template_lang')} /></Field>
            <Field label="Message text" hint="Variables: {order_no} {total} {invoice_no} {shop_name} {shopkeeper} {date}" full><textarea rows={5} value={f.wa_message} onChange={set('wa_message')} /></Field>
          </div>
        </div>
      )}
    </>
  );
}

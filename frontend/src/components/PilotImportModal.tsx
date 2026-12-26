import { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import { api } from '../services/api';

const SAMPLE_CSV = `order_id,awb_number,customer_name,phone,preferred_language,brand_name,product_name,cod_amount,shipping_address,city,state,pincode,ndr_reason
PLT-2001,AWB77882001,Shruti Joshi,+919822012001,mr,AyurGlow Skincare,Night Repair Balm,1199,"Flat 204, Prabhat Road, Pune",Pune,Maharashtra,411004,Customer unavailable - door locked
PLT-2002,AWB77882002,Rakesh Gupta,+919811012002,hi,VedaFit Nutrition,Whey Isolate 1kg,2499,"Block D-12, Rajouri Garden, New Delhi",New Delhi,Delhi,110027,Wrong or incomplete address`;

interface Props {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

export function PilotImportModal({ open, onClose, onImported }: Props) {
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<{
    totalRows: number;
    imported: number;
    duplicates: number;
    failed: number;
    detectedColumns: string[];
  } | null>(null);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.json')) setFormat('json');
    else setFormat('csv');
    const reader = new FileReader();
    reader.onload = () => setContent(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!content.trim()) {
      setError('Upload a CSV/JSON file or paste pilot dataset rows.');
      return;
    }
    setSubmitting(true);
    setError('');
    setSummary(null);
    try {
      const res = await api.importPilotDataset({ format, content });
      setSummary(res);
      onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="glass-card w-full max-w-2xl rounded-2xl p-6 relative max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          aria-label="Close import modal"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 p-2.5">
            <FileSpreadsheet className="h-5 w-5 text-emerald-300" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-white">Import Pilot Pack Dataset</h2>
            <p className="text-xs text-slate-400">
              Auto-maps CSV/JSON columns and tags imported records as <span className="text-emerald-300 font-semibold">PILOT</span> (distinct from demo rows).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="inline-flex rounded-xl border border-slate-700/70 bg-navy-950/70 p-1">
            {(['csv', 'json'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFormat(f)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold uppercase ${
                  format === f ? 'bg-violet-500/30 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => { setFormat('csv'); setContent(SAMPLE_CSV); }} className="btn-secondary py-1.5 px-3 text-xs">
              Load Sample CSV
            </button>
            <label className="btn-secondary py-1.5 px-3 text-xs cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Choose File
              <input type="file" accept=".csv,.json" className="hidden" onChange={handleFileChange} />
            </label>
          </div>
        </div>

        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={8}
          placeholder="Paste CSV or JSON rows here..."
          className="input-field font-mono text-xs"
        />

        {error && (
          <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {summary && (
          <div className="mt-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-200 space-y-1">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4" />
              Import Complete: {summary.imported} imported, {summary.duplicates} duplicates skipped, {summary.failed} failed
            </div>
            <p className="text-[11px] text-emerald-100/80">
              Detected columns: {summary.detectedColumns.join(', ')}
            </p>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="btn-secondary text-xs">
            Close
          </button>
          <button onClick={handleImport} disabled={submitting} className="btn-primary text-xs">
            {submitting ? 'Importing...' : 'Import Dataset'}
          </button>
        </div>
      </div>
    </div>
  );
}

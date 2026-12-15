import { useState } from 'react';

interface PrivacyProps {
  hasData: boolean;
  onExportJson: () => void;
  onDeleteAll: () => void;
}

export function Privacy({ hasData, onExportJson, onDeleteAll }: PrivacyProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const handleExport = () => {
    onExportJson();
    setStatusNotice('Your JSON export has been downloaded.');
  };

  const handleDelete = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    onDeleteAll();
    setConfirmDelete(false);
    setStatusNotice('All check-ins and saved themes have been erased from this browser.');
  };

  return (
    <section id="privacy" className="aarohi-section">
      <div className="wrap">
        <div className="sec-head rv">
          <span className="lbl">Privacy and trust</span>
          <h2 className="aarohi-h2">
            Built so you can <em className="accent">trust</em> what you see.
          </h2>
          <p>
            Your acoustic numbers stay in your browser’s local storage. Raw voice audio is discarded
            immediately after measurement and is never saved.
          </p>
        </div>

        <div className="priv-grid glass rv">
          <div>
            <h3 className="aarohi-h3">Consent first</h3>
            <p>
              Nothing is recorded until you read and agree, and the microphone is requested only
              when you tap Start recording.
            </p>
          </div>
          <div>
            <h3 className="aarohi-h3">Every result explains itself</h3>
            <p>
              You see what changed, what it was compared with, how confident Aarohi is, and other
              everyday reasons like noise or tiredness.
            </p>
          </div>
          <div>
            <h3 className="aarohi-h3">Not a diagnosis</h3>
            <p>
              Aarohi describes shifts from your own usual voice. It never diagnoses and points to
              human support whenever you need it.
            </p>
          </div>
        </div>

        <div className="glass rv mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[24px] px-6 py-5">
          <div className="text-sm text-[#80505D]">
            <span className="font-semibold text-[#581B32]">Data controls: </span>
            Export your feature history or clear everything stored on this device.
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExport}
              disabled={!hasData}
              className="btn-pill ghost sm"
            >
              Export my data (JSON)
            </button>

            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDelete}
                  className="btn-pill sm"
                >
                  Confirm delete all
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="reply-chip text-xs"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleDelete}
                disabled={!hasData}
                className="btn-pill ghost sm"
              >
                Delete all my data
              </button>
            )}
          </div>
        </div>

        {statusNotice && (
          <p className="mt-3 text-sm text-[#581B32]" role="status">
            {statusNotice}
          </p>
        )}
      </div>
    </section>
  );
}

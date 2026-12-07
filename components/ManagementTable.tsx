import { useRef, useState, type FormEvent, type ReactNode } from "react";

type RecordEntry = { id: string; [key: string]: string };

export type RecordActions = {
  onEdit?: () => void;
  onDelete?: () => void;
  isBusy: boolean;
  isProtected: boolean;
};

type SelectField = {
  name: string;
  label: string;
  type: "select";
  options: string[];
  required?: boolean;
};

type InputField = {
  name: string;
  label: string;
  type?: "text" | "number" | "email" | "tel";
  value?: string;
  min?: string;
  max?: string;
  step?: string;
  required?: boolean;
};

export type ManagementTableConfig<TCustomData = RecordEntry> = {
  className?: string;
  tableClass: string;
  title: string;
  description: string;
  addLabel: string;
  searchPlaceholder: string;
  searchLabel: string;
  storageKey: string;
  deletedStorageKey?: string;
  selectable?: boolean;
  deleteLabel?: string;
  breadcrumb?: string;
  summary?: { label: string; value: string; detail: string; icon: string; tone?: "green" | "amber"; progress?: number }[];
  filters?: { label: string; field: string; options: string[] }[];
  additionalFilter?: { label: string; field: string; value: string };
  columns: string[];
  initialRecords: RecordEntry[];
  fields?: (SelectField | InputField)[];
  renderRecord: (record: RecordEntry, actions?: RecordActions) => ReactNode;
  onAddClick?: () => void;
  customAddModal?: (props: {
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: TCustomData) => Promise<void>;
  }) => ReactNode;
};

function readStorage<T = RecordEntry>(key: string): T[] {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}

type ManagementTableProps<TCustomData> = {
  config: ManagementTableConfig<TCustomData>;
  remoteData?: {
    records: RecordEntry[];
    isLoading: boolean;
    error: string | null;
    emptyMessage?: string;
    canAdd?: boolean;
    addDisabledReason?: string;
    onSaveCustomData?: (data: TCustomData) => Promise<void>;
    onEditRecord?: (record: RecordEntry) => void;
    onDeleteRecord?: (record: RecordEntry) => void;
    onDeleteSelected?: (ids: string[]) => Promise<void>;
    onToggleSelectedStatus?: (records: RecordEntry[]) => Promise<void>;
    canToggleSelectedStatus?: boolean;
    isRecordProtected?: (record: RecordEntry) => boolean;
    isMutating?: boolean;
  };
};

function isRecordEntry(value: unknown): value is RecordEntry {
  return typeof value === "object"
    && value !== null
    && "id" in value
    && typeof value.id === "string";
}

export default function ManagementTable<TCustomData = RecordEntry>({
  config,
  remoteData,
}: ManagementTableProps<TCustomData>) {
  const [localRecords, setLocalRecords] = useState<RecordEntry[]>(() => {
    if (remoteData) return [];

    const deletedIds = new Set(config.deletedStorageKey ? readStorage<string>(config.deletedStorageKey) : []);
    const saved = readStorage(config.storageKey)
      .map((record) => ({ ...record, id: record.id || crypto.randomUUID() }))
      .filter((record) => !deletedIds.has(record.id));
    const savedById = new Map<string, RecordEntry>();
    saved.forEach((record) => savedById.set(record.id, record));
    const uniqueSaved = [...savedById.values()];
    if (uniqueSaved.length !== saved.length) {
      localStorage.setItem(config.storageKey, JSON.stringify(uniqueSaved));
    }
    const initial = config.initialRecords
      .filter((record) => !deletedIds.has(record.id))
      .map((record) => ({ ...record, ...savedById.get(record.id) }));
    const initialIds = new Set(initial.map((record) => record.id));
    return [...initial, ...uniqueSaved.filter((record) => !initialIds.has(record.id))];
  });
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [openFilters, setOpenFilters] = useState<Record<string, boolean>>({});
  const [isAdditionalFilterOpen, setIsAdditionalFilterOpen] = useState(false);
  const [additionalFilterEnabled, setAdditionalFilterEnabled] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set<string>());
  const [mutationError, setMutationError] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const records = remoteData?.records ?? localRecords;
  const visibleRecords = records.filter((record) =>
    Object.values(record).join(" ").toLocaleLowerCase("id").includes(search.trim().toLocaleLowerCase("id"))
    && (config.filters ?? []).every(({ field }) => !filters[field] || record[field] === filters[field] || String(record[field] ?? "").startsWith(filters[field]))
    && (!additionalFilterEnabled || !config.additionalFilter || record[config.additionalFilter.field] === config.additionalFilter.value),
  );
  const isSelectableRecord = (record: RecordEntry) =>
    !(remoteData?.isRecordProtected?.(record) ?? false);
  const selectableVisibleRecords = visibleRecords.filter(isSelectableRecord);
  const selectableSelectedRecords = records.filter((record) =>
    selectedIds.has(record.id) && isSelectableRecord(record),
  );

  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);

  async function handleSaveCustomRecord(data: TCustomData) {
    if (remoteData?.onSaveCustomData) {
      await remoteData.onSaveCustomData(data);
      setIsCustomModalOpen(false);
      return;
    }

    if (!isRecordEntry(data)) {
      throw new Error("Data formulir tidak dapat disimpan.");
    }

    const record = data;
    if (!record.id) record.id = crypto.randomUUID();
    const updated = [
      ...readStorage(config.storageKey).filter((savedRecord) => savedRecord.id !== record.id),
      record,
    ];
    localStorage.setItem(config.storageKey, JSON.stringify(updated));
    setLocalRecords((current) => [...current, record]);
    setIsCustomModalOpen(false);
  }

  function addRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const record = Object.fromEntries(new FormData(event.currentTarget)) as RecordEntry;
    record.id = crypto.randomUUID();
    localStorage.setItem(config.storageKey, JSON.stringify([...readStorage(config.storageKey), record]));
    setLocalRecords((current) => [...current, record]);
    event.currentTarget.reset();
    dialogRef.current?.close();
  }

  function toggleSelection(id: string) {
    setSelectedIds((current) => {
      const updated = new Set(current);
      if (updated.has(id)) updated.delete(id);
      else updated.add(id);
      return updated;
    });
  }

  async function deleteSelected() {
    if (!selectableSelectedRecords.length) return;

    const subjectLabel = (config.deleteLabel || "Promo").toLowerCase();
    if (!window.confirm(`Hapus ${selectableSelectedRecords.length} ${subjectLabel} yang dipilih?`)) return;

    if (remoteData?.onDeleteSelected) {
      try {
        setMutationError("");
        await remoteData.onDeleteSelected(selectableSelectedRecords.map((record) => record.id));
        setSelectedIds(new Set());
      } catch (error) {
        setMutationError(error instanceof Error ? error.message : "Data gagal dihapus.");
      }
      return;
    }

    if (!config.deletedStorageKey) return;
    const deletedIds = new Set(readStorage<string>(config.deletedStorageKey));
    selectedIds.forEach((id) => deletedIds.add(id));
    localStorage.setItem(config.deletedStorageKey, JSON.stringify([...deletedIds]));
    localStorage.setItem(config.storageKey, JSON.stringify(
      readStorage(config.storageKey).filter((record) => !selectedIds.has(record.id)),
    ));
    setLocalRecords((current) => current.filter((record) => !selectedIds.has(record.id)));
    setSelectedIds(new Set());
  }

  async function toggleSelectedStatus() {
    if (remoteData?.onToggleSelectedStatus) {
      try {
        setMutationError("");
        await remoteData.onToggleSelectedStatus(selectableSelectedRecords);
        setSelectedIds(new Set());
      } catch (error) {
        setMutationError(error instanceof Error ? error.message : "Status promo gagal diperbarui.");
      }
      return;
    }

    const updated = records.map((record) => selectedIds.has(record.id)
      ? { ...record, status: record.status === "Ditangguhkan" ? "Aktif" : "Ditangguhkan" }
      : record);
    localStorage.setItem(config.storageKey, JSON.stringify(updated));
    setLocalRecords(updated);
  }

  return (
    <main className={`management-view min-h-[calc(100vh-56px)] w-full max-w-full min-w-0 bg-[#EEF5DF] p-5 text-[#181D1A] md:p-6 max-[640px]:p-3.5 ${config.className || ""}`}>
      {config.breadcrumb && (
        <div className="page-breadcrumb mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
          ADMIN PANEL &nbsp;&rsaquo;&nbsp; <span className="text-[#204E2B]">{config.breadcrumb}</span>
        </div>
      )}
      <div className="page-heading mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl min-w-0 flex-1">
          <h1 className="m-0 text-[22px] font-bold leading-tight text-[#181D1A] max-[640px]:text-xl">{config.title}</h1>
          <p className="mt-1 mb-0 text-xs text-[#414941]">{config.description}</p>
        </div>
        <button
          className="add-button inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#FBBF24] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#f59e0b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515] disabled:cursor-not-allowed disabled:opacity-50"
          type="button"
          disabled={remoteData?.canAdd === false || remoteData?.isMutating}
          title={remoteData?.canAdd === false
            ? remoteData.addDisabledReason ?? "Kategori toko belum tersedia."
            : undefined}
          aria-disabled={remoteData?.canAdd === false || remoteData?.isMutating}
          onClick={() => {
            if (config.customAddModal) {
              setIsCustomModalOpen(true);
            } else if (config.onAddClick) {
              config.onAddClick();
            } else {
              dialogRef.current?.showModal();
            }
          }}
        >
          <i className="fa-solid fa-plus text-[11px]" /> {config.addLabel}
        </button>
      </div>
      {config.summary && (
        <section className="management-summary mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Ringkasan">
          {config.summary.map((metric) => (
            <article className="summary-card flex items-start justify-between gap-2.5 rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm" key={metric.label}>
              <div className="flex min-w-0 flex-col">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#414941]">{metric.label}</span>
                <strong className="mt-1 text-2xl font-bold leading-tight text-[#181D1A]">{metric.value}</strong>
                <small className="mt-1.5 text-[11px] font-medium text-[#414941]">{metric.detail}</small>
                {metric.progress !== undefined && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="h-1.5 w-20 overflow-hidden rounded-full bg-[#EBEFEA]">
                      <span className="block h-full rounded-full bg-[#4B6515]" style={{ width: `${Math.min(100, Math.max(0, metric.progress))}%` }} />
                    </span>
                    <small className="text-[10px] font-medium text-[#414941]">{Math.round(metric.progress)}%</small>
                  </div>
                )}
              </div>
              <span className={`summary-icon grid h-9 w-9 shrink-0 place-items-center rounded-xl ${metric.tone === "amber" ? "bg-[#FBBF24]/30 text-[#F59E0B]" : "bg-[#C2DC80]/40 text-[#4B6515]"}`}>
                <i className={`fa-solid ${metric.icon} text-sm`} aria-hidden="true" />
              </span>
            </article>
          ))}
        </section>
      )}
      {mutationError && <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#BA1A1A]" role="alert">{mutationError}</p>}
      <div className="overflow-hidden rounded-xl border border-[#DFE4DF] bg-white shadow-sm">
        <div className="management-toolbar flex flex-wrap items-center gap-2.5 bg-[#C2DC80]/50 p-4">
          <label className="filter-bar flex h-9 min-w-[200px] flex-[1.4] items-center gap-2 rounded-full border border-[#DFE4DF] bg-white px-3.5 text-[#414941] focus-within:ring-2 focus-within:ring-[#4B6515]/30">
            <i className="fa-solid fa-magnifying-glass text-[11px] text-[#4B6515]" />
            <input className="w-full min-w-0 bg-transparent text-xs font-medium text-[#181D1A] outline-none placeholder:text-[#6B7280]" type="search" placeholder={config.searchPlaceholder} aria-label={config.searchLabel} value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          {config.filters?.map((filter) => {
            const selectedValue = filters[filter.field];
            const selectedLabel = selectedValue || filter.label;

            return (
              <div className="table-filter relative" key={filter.field}>
                <span className="sr-only">{filter.label}</span>
                <button
                  type="button"
                  className="flex h-9 min-w-[136px] max-w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg border border-[#DFE4DF] bg-white px-3 py-1.5 text-left text-xs font-semibold text-[#181D1A] transition-colors hover:border-[#4B6515] focus:outline-2 focus:outline-[#4B6515]"
                  onClick={() => setOpenFilters((current) => ({ ...current, [filter.field]: !current[filter.field] }))}
                >
                  <span className="truncate">{selectedLabel}</span>
                  <i className="fa-solid fa-chevron-down text-[10px] text-[#4B6515]" aria-hidden="true" />
                </button>

                {openFilters[filter.field] && (
                  <div className="absolute left-0 right-0 z-20 mt-1.5 overflow-hidden rounded-xl border border-[#DFE4DF] bg-white shadow-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setFilters((current) => ({ ...current, [filter.field]: "" }));
                        setOpenFilters((current) => ({ ...current, [filter.field]: false }));
                      }}
                      className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-xs font-medium transition ${!selectedValue ? "bg-[#C2DC80]/40 text-[#204E2B]" : "text-[#414941] hover:bg-[#EEF5DF]"}`}
                    >
                      <span>{filter.label}</span>
                      {!selectedValue && <i className="fa-solid fa-check text-[10px]" aria-hidden="true" />}
                    </button>
                    {filter.options.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          setFilters((current) => ({ ...current, [filter.field]: option }));
                          setOpenFilters((current) => ({ ...current, [filter.field]: false }));
                        }}
                        className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-xs font-medium transition ${selectedValue === option ? "bg-[#C2DC80]/40 text-[#204E2B]" : "text-[#414941] hover:bg-[#EEF5DF]"}`}
                      >
                        <span>{option}</span>
                        {selectedValue === option && <i className="fa-solid fa-check text-[10px]" aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {config.additionalFilter && (
            <div className="relative">
              <button
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${additionalFilterEnabled ? "border-[#4B6515] bg-[#4B6515] text-white" : "border-[#DFE4DF] bg-white text-[#181D1A] hover:bg-[#EEF5DF]"}`}
                type="button"
                aria-expanded={isAdditionalFilterOpen}
                onClick={() => setIsAdditionalFilterOpen((open) => !open)}
              >
                <i className="fa-solid fa-sliders" aria-hidden="true" /> Filter Tambahan
              </button>
              {isAdditionalFilterOpen && (
                <div className="absolute right-0 z-20 mt-1.5 w-52 rounded-xl border border-[#DFE4DF] bg-white p-3 shadow-lg">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#181D1A]">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-[#4B6515]"
                      checked={additionalFilterEnabled}
                      onChange={(event) => setAdditionalFilterEnabled(event.target.checked)}
                    />
                    {config.additionalFilter.label}
                  </label>
                </div>
              )}
            </div>
          )}
          {config.selectable && (
            <button
              className="table-filter-action grid h-9 w-9 cursor-pointer place-items-center rounded-lg border border-[#DFE4DF] bg-white text-xs text-[#414941] hover:bg-[#EEF5DF]"
              type="button"
              onClick={() => { setSearch(""); setFilters({}); setAdditionalFilterEnabled(false); }}
              aria-label="Atur ulang filter"
            >
              <i className="fa-solid fa-rotate-right" aria-hidden="true" />
              <span className="sr-only">Reset filter</span>
            </button>
          )}
        </div>
        <div className="table-shell overflow-x-auto">
          <table className={`data-table w-full border-collapse text-left text-xs [&_tbody_td]:px-3.5 [&_tbody_td]:py-2.5 [&_tbody_td]:align-middle [&_tbody_td]:text-[#181D1A] [&_tbody_tr:last-child]:border-b-0 ${config.tableClass}`}>
            <thead className="h-10 border-y border-[#DFE4DF] bg-[#C2DC80]/50 text-[#414941]">
              <tr>
                {config.selectable && (
                  <th className="selection-column w-10 px-3.5 py-2.5 text-center">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-[#4B6515]"
                      aria-label="Pilih semua data yang dapat dikelola"
                      checked={selectableVisibleRecords.length > 0 && selectableVisibleRecords.every((record) => selectedIds.has(record.id))}
                      onChange={(event) => setSelectedIds((current) => { const next = new Set(current); selectableVisibleRecords.forEach((record) => event.target.checked ? next.add(record.id) : next.delete(record.id)); return next; })}
                    />
                  </th>
                )}
                {config.columns.map((column: string) => (
                  <th className="whitespace-nowrap px-3.5 py-2.5 text-[10px] font-semibold uppercase tracking-wider" key={column}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
                {visibleRecords.map((record) => {
                  const canSelect = isSelectableRecord(record);
                  return (
                    <tr key={record.id} className={`border-t border-[#DFE4DF] ${config.selectable && canSelect ? "cursor-pointer hover:bg-[#F6FBF5] focus-visible:outline-2 focus-visible:outline-[#4B6515]" : "hover:bg-[#F6FBF5]"} ${selectedIds.has(record.id) ? "selected-promo bg-[#EEF5DF]/50" : ""}`} tabIndex={config.selectable && canSelect ? 0 : undefined} onClick={config.selectable && canSelect ? () => toggleSelection(record.id) : undefined} onKeyDown={config.selectable && canSelect ? (event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        toggleSelection(record.id);
                      }
                    } : undefined}>
                      {config.selectable && <td className="selection-column px-3.5 py-2.5 text-center"><input type="checkbox" className="h-3.5 w-3.5 accent-[#4B6515]" aria-label={`Pilih ${record.name || record.store || record.id}`} checked={selectedIds.has(record.id)} disabled={!canSelect} onChange={() => toggleSelection(record.id)} onClick={(event) => event.stopPropagation()} /></td>}
                      {config.renderRecord(record, {
                        onEdit: remoteData?.onEditRecord ? () => remoteData.onEditRecord?.(record) : undefined,
                        onDelete: remoteData?.onDeleteRecord ? () => remoteData.onDeleteRecord?.(record) : undefined,
                        isBusy: Boolean(remoteData?.isMutating),
                        isProtected: !canSelect,
                      })}
                    </tr>
                  );
                })}
              {!visibleRecords.length && (
                <tr>
                  <td
                    className="empty-table px-3.5 py-8 text-center text-xs text-[#414941]"
                    colSpan={config.columns.length + (config.selectable ? 1 : 0)}
                    role={remoteData?.isLoading || remoteData?.error ? "status" : undefined}
                  >
                    {remoteData?.isLoading
                      ? "Memuat data..."
                      : remoteData?.error
                        ? remoteData.error
                        : records.length === 0
                          ? remoteData?.emptyMessage ?? "Data tidak ditemukan."
                          : "Data tidak ditemukan."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {config.selectable && (
          <div className="promo-actions flex flex-wrap items-center gap-2.5 border-t border-[#DFE4DF] bg-[#C2DC80]/50 px-4 py-2.5">
            <span className="selected-promo-count mr-auto flex items-center gap-2 text-xs font-semibold text-[#414941]" aria-live="polite">
              Terpilih: <strong className="rounded-full bg-[#C2DC80] px-2 py-0.5 text-[11px] font-bold text-[#204E2B]">{selectableSelectedRecords.length}</strong>
            </span>
            <button
              className="delete-promos-button inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-[#BA1A1A] hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              type="button"
              disabled={!selectableSelectedRecords.length || remoteData?.isMutating}
              onClick={deleteSelected}
            >
              <i className="fa-solid fa-trash-can" /> {config.deleteLabel || "Hapus Promo"}
            </button>
            <button
              className="bulk-action-button inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#DFE4DF] bg-white px-3 text-xs font-semibold text-[#204E2B] hover:bg-[#EEF5DF] disabled:cursor-not-allowed disabled:opacity-50"
              type="button"
              disabled={!selectableSelectedRecords.length || remoteData?.isMutating || remoteData?.canToggleSelectedStatus === false}
              onClick={toggleSelectedStatus}
            >
              <i className="fa-regular fa-circle-pause" /> Nonaktifkan Sementara
            </button>
          </div>
        )}
      </div>
      {config.customAddModal ? (
        config.customAddModal({
          isOpen: isCustomModalOpen,
          onClose: () => setIsCustomModalOpen(false),
          onSave: handleSaveCustomRecord,
        })
      ) : config.fields ? (
        <dialog className="create-dialog m-auto w-[min(92vw,480px)] rounded-xl border border-[#dce8c5] bg-white p-0 text-[#222a21] shadow-2xl backdrop:bg-black/40" ref={dialogRef}>
          <form className="create-form p-5" onSubmit={addRecord}>
            <h2 className="mb-4 text-base font-bold">{config.addLabel}</h2>
            <div className="create-fields grid gap-3 sm:grid-cols-2">
              {config.fields.map((field) => (
                <label className="grid gap-1 text-[9px] font-medium text-[#4b5842]" key={field.name}>{field.label}
                  {field.type === "select" ? <select className="h-9 rounded-md border border-[#dce8c5] bg-white px-2 text-[10px] text-[#222a21] focus:outline-2 focus:outline-[#496d2e]" name={field.name} required={field.required ?? true}>{field.options.map((option) => <option value={option} key={option}>{option}</option>)}</select> : <input className="h-9 rounded-md border border-[#dce8c5] bg-white px-2 text-[10px] text-[#222a21] focus:outline-2 focus:outline-[#496d2e]" name={field.name} type={field.type || "text"} min={field.min} max={field.max} step={field.step} defaultValue={field.value} required={field.required ?? true} />}
                </label>
              ))}
            </div>
            <div className="create-actions mt-5 flex justify-end gap-2"><button className="cancel-button rounded-md border border-[#dce8c5] bg-white px-3 py-2 text-[10px] font-semibold text-[#4b5842] hover:bg-[#f2f7e5]" type="button" onClick={() => dialogRef.current?.close()}>Batal</button><button className="add-button rounded-md bg-[#ffb91b] px-3 py-2 text-[10px] font-semibold text-white hover:bg-[#eba900]" type="submit">Simpan</button></div>
          </form>
        </dialog>
      ) : null}
    </main>
  );
}
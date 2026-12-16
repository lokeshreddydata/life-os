"use client";
import { useActionState, useRef, useState } from "react";
import { MAX_RECORD_BYTES, RECORD_CATEGORIES, RECORD_CATEGORY_LABELS } from "@lifeos/validation";
import { updateRecordAction, uploadRecordAction } from "@/actions/records";
import { initialActionState, type ActionState } from "@/actions/types";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/field";

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.heic,.txt,application/pdf,image/jpeg,image/png,image/webp,image/heic,text/plain";

export interface RecordFormValues {
  id: string;
  title: string;
  category: string;
  record_date: string | null;
  tags: string[];
  notes: string | null;
}

/** Upload a new record, or edit an existing record's details (the file itself is never replaced). */
export function RecordForm({ today, record }: { today: string; record?: RecordFormValues }) {
  const ref = useRef<HTMLFormElement>(null);
  const [tooBig, setTooBig] = useState(false);
  const [state, run, pending] = useActionState(async (prev: ActionState, form: FormData) => {
    const result = record ? await updateRecordAction(record.id, prev, form) : await uploadRecordAction(prev, form);
    if (result.ok && !record) ref.current?.reset();
    return result;
  }, initialActionState);
  const fe = state.fieldErrors ?? {};
  return (
    <form ref={ref} action={run} className="space-y-3">
      {record ? null : (
        <Field label="File" htmlFor="file" error={tooBig ? "Files can be up to 25 MB." : fe.file} hint="PDF, JPEG, PNG, WebP, HEIC or plain text, up to 25 MB.">
          <Input
            id="file"
            name="file"
            type="file"
            accept={ACCEPT}
            required
            onChange={(e) => setTooBig((e.currentTarget.files?.[0]?.size ?? 0) > MAX_RECORD_BYTES)}
            className="py-2 file:mr-3 file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:py-1 file:text-[13px]"
          />
        </Field>
      )}
      <Field label="Title" htmlFor="title" error={fe.title}>
        <Input id="title" name="title" maxLength={160} required defaultValue={record?.title} placeholder="Blood test, December" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type" htmlFor="category" error={fe.category}>
          <Select id="category" name="category" defaultValue={record?.category ?? "blood_test"}>
            {RECORD_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {RECORD_CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Date of record" htmlFor="recordDate" error={fe.recordDate}>
          <Input id="recordDate" name="recordDate" type="date" max={today} defaultValue={record?.record_date ?? undefined} />
        </Field>
      </div>
      <Field label="Tags" htmlFor="tags" error={fe.tags} hint="Separate with commas, e.g. thyroid, annual checkup">
        <Input id="tags" name="tags" maxLength={500} defaultValue={record?.tags.join(", ")} />
      </Field>
      <Field label="Notes (optional)" htmlFor="notes" error={fe.notes}>
        <Textarea id="notes" name="notes" maxLength={2000} defaultValue={record?.notes ?? undefined} />
      </Field>
      <div className="flex items-center justify-between gap-3">
        {state.error ? <FormError message={state.error} /> : state.ok ? <p role="status" className="text-[12.5px] text-success">{record ? "Saved." : "Uploaded. Only you can see it."}</p> : <span />}
        <Button type="submit" loading={pending} disabled={tooBig}>
          {record ? "Save details" : "Upload"}
        </Button>
      </div>
    </form>
  );
}

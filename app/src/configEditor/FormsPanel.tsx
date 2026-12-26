import { useState } from "react";
import { isLead } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { configSeason } from "../data/formConfig";
import { useScoutData } from "../scout/ScoutData";
import { type FormId, formIds, formName } from "./doc";
import { type Draft, FormEditor } from "./FormEditor";
import "./configEditor.css";

export function FormsPanel() {
  const roles = useRoles();
  const canEdit = roles.status === "ready" && isLead(roles.roles);
  const season = configSeason(useScoutData().eventKey);
  const [form, setForm] = useState<FormId>("scout");
  const [drafts, setDrafts] = useState<Record<string, Draft | null>>({});
  const slot = (id: FormId) => `${season}.${id}`;
  return (
    <section className="panel" aria-labelledby="forms-h">
      <h2 id="forms-h">Team forms</h2>
      <p className="secondary">
        {canEdit
          ? `The ${season} scout, pit and prescout forms. A saved change reaches every signed-in device.`
          : `The ${season} scout, pit and prescout forms your team uses.`}
      </p>
      <div className="actions">
        {formIds.map((id) => (
          <button
            key={id}
            type="button"
            className={id === form ? "btn primary" : "btn"}
            aria-pressed={id === form}
            onClick={() => setForm(id)}
          >
            {formName[id]}
            {drafts[slot(id)] ? " (unsaved)" : ""}
          </button>
        ))}
      </div>
      <h3 className="ce-h3">{`${formName[form]}, ${season}`}</h3>
      <FormEditor
        key={slot(form)}
        form={form}
        season={season}
        canEdit={canEdit}
        draft={drafts[slot(form)] ?? null}
        setDraft={(next) => setDrafts((d) => ({ ...d, [slot(form)]: next }))}
      />
    </section>
  );
}

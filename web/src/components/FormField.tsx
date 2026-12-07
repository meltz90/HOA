import type { FieldDef, Option } from '../types';
import { PermissionOption } from '../lib/permissions';

interface FormFieldProps {
  field: FieldDef;
  value: any;
  options: Option[] | PermissionOption[];
  onChange: (name: string, value: unknown) => void;
  required?: boolean;
}

export function FormField({ field, value, options, onChange, required }: FormFieldProps) {
  const id = `field-${field.name}`;
  const isRequired = required ?? field.required;
  const spanClass = field.span2 ? 'span-2' : undefined;
  const type = field.type ?? 'text';

  if (type === 'multiselect') {
    const selected: string[] = Array.isArray(value) ? value : [];
    return (
      <div className={`field ${spanClass ?? ''}`}>
        <label htmlFor={id}>
          {field.label}
          {isRequired ? <span className="req">*</span> : null}
        </label>
        <div className={`checkbox-grid ${spanClass ? '' : 'permissions-grid'}`} id={id}>
          {options.map((option, index) => {
            // If this is a permission option with category header, render category header
            if ((option as PermissionOption).isCategoryHeader && index > 0) {
              return (
                <div key={option.value} className="permission-category-header">
                  {option.label}
                </div>
              );
            }
            return (
              <label className="checkbox-item" key={option.value}>
                <input
                  type="checkbox"
                  checked={selected.includes(option.value)}
                  onChange={(event) => {
                    const next = event.target.checked
                      ? [...selected, option.value]
                      : selected.filter((item) => item !== option.value);
                    onChange(field.name, next);
                  }}
                />
                {option.label}
              </label>
            );
          })}
        </div>
        {field.help ? <div className="field-help">{field.help}</div> : null}
      </div>
    );
  }

  if (type === 'checkbox') {
    return (
      <div className={`field ${spanClass ?? ''}`}>
        <label className="checkbox-item" htmlFor={id} style={{ fontWeight: 600 }}>
          <input
            id={id}
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => onChange(field.name, event.target.checked)}
          />
          {field.label}
        </label>
        {field.help ? <div className="field-help">{field.help}</div> : null}
      </div>
    );
  }

  if (type === 'textarea') {
    return (
      <div className={`field ${spanClass ?? ''}`}>
        <label htmlFor={id}>
          {field.label}
          {isRequired ? <span className="req">*</span> : null}
        </label>
        <textarea
          id={id}
          value={value ?? ''}
          required={isRequired}
          onChange={(event) => onChange(field.name, event.target.value)}
        />
        {field.help ? <div className="field-help">{field.help}</div> : null}
      </div>
    );
  }

  if (type === 'select' || field.relation) {
    return (
      <div className={`field ${spanClass ?? ''}`}>
        <label htmlFor={id}>
          {field.label}
          {isRequired ? <span className="req">*</span> : null}
        </label>
        <select
          id={id}
          value={value ?? ''}
          required={isRequired}
          onChange={(event) => onChange(field.name, event.target.value)}
        >
          <option value="">{isRequired ? 'Select…' : '— None —'}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {field.help ? <div className="field-help">{field.help}</div> : null}
      </div>
    );
  }

  const inputType =
    type === 'datetime'
      ? 'datetime-local'
      : type === 'email'
        ? 'email'
        : type === 'password'
          ? 'password'
          : type === 'number'
            ? 'number'
            : type === 'date'
              ? 'date'
              : 'text';

  return (
    <div className={`field ${spanClass ?? ''}`}>
      <label htmlFor={id}>
        {field.label}
        {isRequired ? <span className="req">*</span> : null}
      </label>
      <input
        id={id}
        type={inputType}
        value={value ?? ''}
        required={isRequired}
        step={type === 'number' ? 'any' : undefined}
        onChange={(event) => onChange(field.name, event.target.value)}
      />
      {field.help ? <div className="field-help">{field.help}</div> : null}
    </div>
  );
}

import type { ReactNode } from 'react';

export interface Option {
  value: string;
  label: string;
}

export type FieldType =
  | 'text'
  | 'email'
  | 'password'
  | 'number'
  | 'date'
  | 'datetime'
  | 'textarea'
  | 'select'
  | 'multiselect'
  | 'checkbox';

export interface RelationConfig {
  endpoint: string;
  label: (item: any) => string;
  value?: string;
}

export interface FieldDef {
  name: string;
  label: string;
  type?: FieldType;
  options?: Option[];
  relation?: RelationConfig;
  required?: boolean;
  list?: boolean;
  form?: boolean;
  defaultValue?: unknown;
  help?: string;
  span2?: boolean;
  render?: (item: any) => ReactNode;
}

export interface ResourceConfig {
  title: string;
  subtitle?: string;
  singular: string;
  endpoint: string;
  permission: string;
  managePermission?: string;
  fields: FieldDef[];
  searchPlaceholder?: string;
  allowCreate?: boolean;
  allowEdit?: boolean;
  allowDelete?: boolean;
}

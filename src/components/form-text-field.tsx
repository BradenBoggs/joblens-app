import {
  type FieldPath,
  type FieldValues,
  type UseControllerProps,
  useController,
} from 'react-hook-form';

import { TextField, type TextFieldProps } from '@/components/text-field';

type FormTextFieldProps<Values extends FieldValues> = Omit<
  TextFieldProps,
  'value' | 'onChangeText' | 'onBlur' | 'error' | 'ref'
> &
  Pick<UseControllerProps<Values, FieldPath<Values>>, 'control' | 'name'>;

/**
 * A `TextField` connected to a react-hook-form form through `useController`:
 * it shows the field's value and its schema error, and lets the form focus it
 * when a submit finds a problem.
 */
export function FormTextField<Values extends FieldValues>({
  control,
  name,
  ...props
}: FormTextFieldProps<Values>) {
  const {
    field: { ref, value, onChange, onBlur },
    fieldState: { error },
  } = useController({ control, name });

  return (
    <TextField
      {...props}
      ref={ref}
      value={value}
      onChangeText={onChange}
      onBlur={onBlur}
      error={error?.message}
    />
  );
}

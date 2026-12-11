import type { InputProps } from 'panelui-native/components/input';
import { Input } from 'panelui-native/components/input';
import { Label } from 'panelui-native/components/label';
import type { RadioGroupItemProps } from 'panelui-native/components/radio-group';
import { RadioGroup } from 'panelui-native/components/radio-group';
import type { SelectProps } from 'panelui-native/components/select';
import { Select } from 'panelui-native/components/select';
import { Text } from 'panelui-native/primitives/text';
import { cn } from 'panelui-native/utils/cn';
import type { ReactNode } from 'react';
import { View } from 'react-native';

export type FormFieldProps = {
	children: ReactNode;
	className?: string;
	description?: string;
	errorMessage?: string;
	isRequired?: boolean;
	label: string;
};

/**
 * The label, control and helper line every field in a form shares.
 *
 * This mirrors Input's own label block: a 14px medium label, a 6dp gap and a
 * 14px helper line, so a Select reads as the same family of field as the
 * text inputs beside it.
 */
export const FormField = ({
	children,
	className,
	description,
	errorMessage,
	isRequired,
	label,
}: FormFieldProps) => (
	<View className={cn('w-full gap-1.5', className)}>
		{/* biome-ignore lint/a11y/noLabelWithoutControl: the panelui Label is visual text; the sibling control is the field's input */}
		<Label isInvalid={!!errorMessage} isRequired={isRequired}>
			{label}
		</Label>
		{children}
		{errorMessage ? (
			<Text className='text-destructive text-sm'>{errorMessage}</Text>
		) : description ? (
			<Text className='text-muted-foreground text-sm'>{description}</Text>
		) : null}
	</View>
);

/**
 * A card RadioGroup.Item at the 44pt control height every form shares.
 *
 * The card variant ships as a 58pt row with a 16pt label, which reads heavier
 * than every other control beside it. The height and padding overrides bring
 * the row back to 44pt, and the label override drops it to the shared 14pt.
 */
export const FormChoiceItem = ({
	className,
	labelClassName,
	...props
}: RadioGroupItemProps) => (
	<RadioGroup.Item
		{...props}
		className={cn('h-11 min-h-0 items-center px-3.5 py-0', className)}
		labelClassName={cn('text-sm', labelClassName)}
	/>
);

/** An Input at the 44pt control height every form shares. */
export const FormInput = (props: InputProps) => (
	<Input {...props} className={cn('h-11', props.className)} />
);

export type FormSelectProps = SelectProps & {
	description?: string;
	errorMessage?: string;
	fieldClassName?: string;
	isRequired?: boolean;
	label: string;
};

/**
 * A Select under a FormField, at the shared control height.
 *
 * The sheet keeps a title: it falls back to the field's label when the caller
 * does not name one.
 */
export const FormSelect = ({
	label,
	description,
	errorMessage,
	isRequired,
	fieldClassName,
	title,
	triggerClassName,
	valueClassName,
	...props
}: FormSelectProps) => (
	<FormField
		className={fieldClassName}
		description={description}
		errorMessage={errorMessage}
		isRequired={isRequired}
		label={label}
	>
		<Select
			title={title ?? label}
			triggerClassName={cn('h-11 px-3.5 py-0', triggerClassName)}
			valueClassName={cn('font-normal', valueClassName)}
			{...props}
		/>
	</FormField>
);

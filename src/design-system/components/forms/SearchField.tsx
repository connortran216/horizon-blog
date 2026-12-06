import { forwardRef, type ReactNode } from 'react'
import { Box } from '@chakra-ui/react'
import { FiSearch, FiX } from 'react-icons/fi'

import { space, transitionFor } from '../../../theme/tokens'
import { IconButton } from '../actions'
import { Field } from './Field'
import { Input, type InputProps } from './Input'

export interface SearchFieldProps extends Omit<InputProps, 'type' | 'aria-label'> {
  /** The field's name. It is always present and never drawn: the glyph says "search" to the eye. */
  label: string
  /** When given, a clear button replaces `trailing` as soon as the field holds text. */
  onClear?: () => void
  clearLabel?: string
  /** Shown at the end of an empty field - a shortcut hint, for instance. Decorative. */
  trailing?: ReactNode
  /**
   * `pill` is the field on a page. `plain` has no border, fill or ring of its own, for a surface
   * that is already the field's frame - the search palette.
   */
  variant?: 'pill' | 'plain'
}

/*
 * The palette is a dialog holding one field, focused for as long as it is open: the caret and the
 * glyph's colour mark it, and a ring would only draw a second frame inside the dialog's own.
 */
const PLAIN_STYLE = {
  minH: space[16],
  border: 'none',
  bg: 'transparent',
  _hover: { bg: 'transparent' },
  _focusVisible: { boxShadow: 'none', outline: 'none', bg: 'transparent' },
} as const

/**
 * The one search field: a pill with a search glyph at its start and, once it
 * holds text, a clear button at its end.
 *
 * It is a pill so it does not read as one more form control beside the
 * rectangular selects it usually sits next to. The label is wired through
 * `Field` like every other input and hidden, because the glyph already names
 * the control for a sighted reader.
 *
 * The glyph and the clear button sit a layer above the input: Chakra lifts a
 * focused input to `z-index: 1`, which paints its background over anything
 * positioned on the same layer before it.
 */
export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  { label, onClear, clearLabel = 'Clear search', trailing, variant = 'pill', value, ...rest },
  ref,
) {
  const hasText = typeof value === 'string' && value.length > 0
  const showClear = onClear !== undefined && hasText
  const showTrailing = !showClear && trailing !== undefined

  return (
    <Box
      position="relative"
      sx={{
        '&:focus-within [data-search-glyph]': { color: 'action.primary' },
        '& input::-webkit-search-cancel-button': { display: 'none' },
      }}
    >
      <Box
        data-search-glyph=""
        aria-hidden="true"
        position="absolute"
        insetInlineStart={space[4]}
        top="50%"
        transform="translateY(-50%)"
        display="flex"
        color="text.muted"
        pointerEvents="none"
        zIndex={2}
        transition={transitionFor('color', 'fast')}
      >
        <FiSearch />
      </Box>
      <Field label={label} labelHidden>
        <Input
          ref={ref}
          type="search"
          value={value}
          borderRadius={variant === 'plain' ? 0 : 'tag'}
          {...(variant === 'plain' ? PLAIN_STYLE : {})}
          ps={space[12]}
          pe={showClear || showTrailing ? space[12] : space[4]}
          {...rest}
        />
      </Field>
      {showClear ? (
        <Box
          position="absolute"
          insetInlineEnd={space[2]}
          top="50%"
          transform="translateY(-50%)"
          display="flex"
          zIndex={2}
        >
          <IconButton
            label={clearLabel}
            icon={<FiX />}
            tone="quiet"
            size="sm"
            borderRadius="tag"
            onClick={onClear}
          />
        </Box>
      ) : null}
      {showTrailing ? (
        <Box
          aria-hidden="true"
          position="absolute"
          insetInlineEnd={space[4]}
          top="50%"
          transform="translateY(-50%)"
          display="flex"
          pointerEvents="none"
          zIndex={2}
        >
          {trailing}
        </Box>
      ) : null}
    </Box>
  )
})

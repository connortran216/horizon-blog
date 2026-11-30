/**
 * The notice the editor shows once after an import: "Imported as a draft from {source}" and, when
 * any image could not be brought over, which ones and why.
 *
 * Every address here came from someone else's page, so it is a React text node and nothing else:
 * never a link, never an image, never markup. It sits in a `bdi` (an address can mix directions)
 * and wraps anywhere, so 20 long addresses cannot widen the page. Dismiss only hides the notice;
 * it does not touch the router state, because rewriting history state would re-run the editor's
 * post load.
 */

import { Box } from '@chakra-ui/react'

import { Button, FeedbackSurface, Reveal, Stack, Text } from '../../../design-system'
import { skipReasonText } from '../import.logic'
import type { ImportReport } from '../import.types'

export interface ImportReportNoticeProps {
  report: ImportReport
  onDismiss: () => void
}

const sentence = (phrase: string): string => `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}.`

const detailFor = (count: number): string | undefined =>
  count === 0
    ? undefined
    : `${count} ${count === 1 ? "image couldn't" : "images couldn't"} be brought over. Upload ${
        count === 1 ? 'it' : 'them'
      } again where ${count === 1 ? 'it belongs' : 'they belong'}:`

export const ImportReportNotice = ({ report, onDismiss }: ImportReportNoticeProps) => {
  const name = `Imported as a draft from ${report.sourceLabel}`
  const hidden = report.skippedCount - report.skipped.length

  return (
    <Reveal trigger="mount">
      <FeedbackSurface
        tone="success"
        headline={
          <>
            Imported as a draft from <bdi>{report.sourceLabel}</bdi>
          </>
        }
        detail={detailFor(report.skippedCount)}
        align="start"
        role="region"
        aria-label={name}
        overflowWrap="anywhere"
        data-import-report
      >
        {report.skipped.length > 0 ? (
          <Stack as="ul" gap={2} listStyleType="none" margin={0} padding={0}>
            {report.skipped.map((item, index) => (
              <Box as="li" key={`${index}:${item.sourceUrl}`} overflowWrap="anywhere">
                <Text as="span" recipe="body">
                  <bdi>{item.sourceUrl}</bdi>
                </Text>
                <Text as="span" recipe="metadata">
                  {' '}
                  {sentence(skipReasonText(item.reason))}
                </Text>
              </Box>
            ))}
          </Stack>
        ) : null}
        {hidden > 0 ? <Text recipe="metadata">{`And ${hidden} more.`}</Text> : null}
        <Button tone="secondary" size="sm" onClick={onDismiss}>
          Dismiss
        </Button>
      </FeedbackSurface>
    </Reveal>
  )
}

import { Box } from '@chakra-ui/react'

import { CodeBlock, FeedbackSurface, Heading, Section, Stack, Text } from '../../../design-system'
import { setupSnippets } from '../mcpConnections.logic'

export interface AgentSetupSectionProps {
  /** The Writer MCP address from runtime config. `null` when no address is configured: nothing to copy, so no snippets are shown. */
  mcpUrl: string | null
}

/** How to connect an agent: the address, then one short entry per tool. */
export function AgentSetupSection({ mcpUrl }: AgentSetupSectionProps) {
  return (
    <Section density="compact" aria-labelledby="mcp-setup-title">
      <Stack gap={4}>
        <Heading as="h2" recipe="sectionTitle" id="mcp-setup-title">
          Connect an agent
        </Heading>
        {mcpUrl === null ? (
          <FeedbackSurface
            tone="empty"
            headline="The Horizon Writer address isn't configured yet."
            detail="Ask the site owner to set it. Apps you already connected still show below."
            align="start"
          />
        ) : (
          <>
            <Stack gap={2}>
              <Text recipe="metadata">Horizon Writer MCP address</Text>
              <CodeBlock code={mcpUrl} marginBlock={0}>
                {mcpUrl}
              </CodeBlock>
            </Stack>
            <Stack as="ul" gap={6} m={0} p={0} listStyleType="none">
              {setupSnippets(mcpUrl).map((entry) => (
                <Box as="li" key={entry.id}>
                  <Stack gap={2}>
                    <Heading as="h3" recipe="cardTitle">
                      {entry.title}
                    </Heading>
                    <Text recipe="body">{entry.intro}</Text>
                    {entry.code === null ? null : (
                      <CodeBlock code={entry.code} language={entry.language} marginBlock={0}>
                        {entry.code}
                      </CodeBlock>
                    )}
                  </Stack>
                </Box>
              ))}
            </Stack>
          </>
        )}
        <Text recipe="body">
          Your agent opens Horizon and asks you to approve it; you can disconnect it here at any
          time.
        </Text>
      </Stack>
    </Section>
  )
}

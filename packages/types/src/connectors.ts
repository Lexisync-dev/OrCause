export const connectorKinds = [
  "rabbitmq",
  "notion",
  "telegram",
  "discord",
  "s3",
  "kafka",
] as const;
export type ConnectorKind = (typeof connectorKinds)[number];
export const isConnector = (kind: string): kind is ConnectorKind =>
  connectorKinds.some((k) => k === kind);

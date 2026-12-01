import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput } from "react-native";
import {
  useCheckPayPalRefund,
  useRefundOrder,
} from "@/data/useOrderPayment";
import { formatCents } from "@/lib/format";
import { centsToInput, inputToCents } from "@/lib/money-input";
import { openLink } from "@/lib/open-link";
import { colors, spacing } from "@/lib/theme";
import Card from "@/components/Card";
import PrimaryButton from "@/components/PrimaryButton";
import SwitchRow from "@/components/SwitchRow";

type Props = {
  orderId: string;
  refundUrl: string;
  remainingCents: number;
  refundedCents: number;
  totalCents: number;
  currency: string;
};

export default function PayPalRefundCard({
  orderId,
  refundUrl,
  remainingCents,
  refundedCents,
  totalCents,
  currency,
}: Props) {
  const [amount, setAmount] = useState(centsToInput(remainingCents));
  const [restock, setRestock] = useState(true);
  const refund = useRefundOrder(orderId);
  const check = useCheckPayPalRefund(orderId);
  const partial = refundedCents > 0 && refundedCents < totalCents;

  const cents = inputToCents(amount);
  const valid = cents != null && cents > 0 && cents <= remainingCents;
  const isFull = cents === remainingCents;

  function confirm() {
    if (!valid || cents == null) return;
    const money = formatCents(cents, currency);
    Alert.alert(
      `Refund ${money}?`,
      "It goes back to the customer through PayPal. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Refund",
          style: "destructive",
          onPress: () =>
            refund.mutate(
              { amountCents: cents, restock: isFull && restock },
              {
                onSuccess: (result) =>
                  Alert.alert("Refund sent", result.message),
                onError: (error) => Alert.alert("Refund failed", error.message),
              },
            ),
        },
      ],
    );
  }

  return (
    <Card title="Refund">
      {partial ? (
        <Text style={styles.badge}>
          Partially refunded {formatCents(refundedCents, currency)}
        </Text>
      ) : null}
      {remainingCents > 0 ? (
        <>
          <Text style={styles.note}>
            Refund from Vendl when you can. Open in PayPal only if Vendl cannot
            refund this payment.
          </Text>
          <Text style={styles.label}>Amount</Text>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            style={styles.input}
            accessibilityLabel="Refund amount"
          />
          <Text style={styles.hint}>
            of {formatCents(remainingCents, currency)}
          </Text>
          {isFull ? (
            <SwitchRow
              label="Return items to stock"
              value={restock}
              onChange={setRestock}
            />
          ) : null}
          <PrimaryButton
            label={refund.isPending ? "Refunding…" : "Refund"}
            onPress={confirm}
            disabled={!valid || refund.isPending}
          />
        </>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => void openLink(refundUrl)}
        style={({ pressed }) => [styles.link, pressed && styles.dimmed]}
      >
        <Text style={styles.linkText}>Open in PayPal</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={check.isPending}
        onPress={() =>
          check.mutate(undefined, {
            onSuccess: (result) => Alert.alert("Refund status", result.message),
            onError: (error) =>
              Alert.alert("Couldn't check PayPal", error.message),
          })
        }
        style={({ pressed }) => [
          styles.link,
          (pressed || check.isPending) && styles.dimmed,
        ]}
      >
        <Text style={styles.linkText}>
          {check.isPending ? "Checking…" : "Check refund status"}
        </Text>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    color: colors.text,
    fontWeight: "700",
    fontSize: 13,
  },
  note: { color: colors.muted, fontSize: 14 },
  label: { color: colors.text, fontWeight: "600", fontSize: 14 },
  input: {
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  hint: { color: colors.muted, fontSize: 13 },
  link: { alignItems: "center", paddingVertical: spacing.sm },
  linkText: { color: colors.brand, fontWeight: "600", fontSize: 15 },
  dimmed: { opacity: 0.6 },
});

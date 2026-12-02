import { StyleSheet, View } from "react-native";
import type { DiscountInputValues } from "@contracts/mobile/discounts";
import { DISCOUNT_APPLY_OPTIONS, DISCOUNT_TYPE_OPTIONS, type SetDiscountField } from "@/lib/discount-form";
import { spacing } from "@/lib/theme";
import Card from "@/components/Card";
import ChipRow from "@/components/ChipRow";
import FormField from "@/components/FormField";

type Props = { values: DiscountInputValues; set: SetDiscountField };

/** How shoppers get it, label and what the discount takes off. */
export default function DiscountBasicsCard({ values, set }: Props) {
  const automatic = values.applyMode === "AUTOMATIC";
  return (
    <Card title="Discount">
      <View style={styles.stack}>
        <ChipRow
          options={DISCOUNT_APPLY_OPTIONS}
          value={values.applyMode}
          onChange={(applyMode) => set("applyMode", applyMode)}
        />
        {automatic ? null : (
          <FormField
            label="Code"
            value={values.code}
            onChangeText={(code) => set("code", code.toUpperCase())}
            autoCapitalize="characters"
            placeholder="SUMMER10"
            hint="What customers type at checkout."
          />
        )}
        <FormField
          label={automatic ? "Name" : "Name (optional)"}
          value={values.name}
          onChangeText={(name) => set("name", name)}
          placeholder={automatic ? "Spend & save" : "Only you see this"}
          hint={automatic ? "Shown in the cart when it applies." : undefined}
        />
        <ChipRow options={DISCOUNT_TYPE_OPTIONS} value={values.type} onChange={(type) => set("type", type)} />
        <View style={styles.row}>
          {values.type !== "FREE_DELIVERY" ? (
            <FormField
              label={values.type === "PERCENT_OFF" ? "Percent off" : "Amount off"}
              value={values.value}
              onChangeText={(value) => set("value", value)}
              keyboardType="decimal-pad"
              placeholder={values.type === "PERCENT_OFF" ? "10" : "5.00"}
            />
          ) : null}
          <FormField
            label={automatic ? "Min spend (required)" : "Minimum spend"}
            value={values.minOrder}
            onChangeText={(minOrder) => set("minOrder", minOrder)}
            keyboardType="decimal-pad"
            placeholder={automatic ? "50.00" : "None"}
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  row: { flexDirection: "row", gap: spacing.sm },
});

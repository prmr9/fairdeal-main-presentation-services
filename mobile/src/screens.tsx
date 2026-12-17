import React, { useEffect, useState } from "react";
import {
  View,
  ScrollView,
  Pressable,
  StyleSheet,
  Alert,
  Platform,
  Share,
} from "react-native";
import { T, Button, Input, Empty, Busy, Art, Quantity, C, u } from "./ui";
import { api, money, title, type Row } from "./api";
export const confirmAction = (message: string, fn: () => void) => {
  if (Platform.OS === "web") {
    if (window.confirm(message)) fn();
  } else
    Alert.alert("Kirana Quick", message, [
      { text: "Back", style: "cancel" },
      { text: "Continue", onPress: fn },
    ]);
};
type Props = {
  go: (screen: string, params?: any) => void;
  notify: (s: string) => void;
  run: (f: () => Promise<void>) => void;
  busy: boolean;
  refresh: () => Promise<void>;
  params?: any;
};
export function Addresses({ go, notify, run, busy, refresh, params }: Props) {
  const [rows, setRows] = useState<Row[] | null>(null),
    [edit, setEdit] = useState<any>(params?.new ? {} : null);
  const load = () => api("/addresses").then(setRows);
  useEffect(() => {
    void load();
  }, []);
  const blank = {
    label: "Shop",
    name: "",
    phone: "",
    line1: "",
    line2: "",
    city: "Gurugram",
    state: "Haryana",
    pincode: "122001",
    primary: true,
  };
  return (
    <View style={{ padding: 18 }}>
      {edit ? (
        <>
          <T bold style={u.heading}>
            {edit.id ? "Edit address" : "Add an address"}
          </T>
          {[
            "label",
            "name",
            "phone",
            "line1",
            "line2",
            "city",
            "state",
            "pincode",
          ].map((k) => (
            <Input
              key={k}
              label={
                (
                  {
                    line1: "Shop / building / street",
                    line2: "Landmark (optional)",
                    name: "Contact name",
                  } as any
                )[k] || title(k)
              }
              value={edit[k] ?? blank[k as keyof typeof blank]}
              onChangeText={(v: string) =>
                setEdit({ ...blank, ...edit, [k]: v })
              }
              keyboardType={
                k === "phone" || k === "pincode" ? "number-pad" : "default"
              }
            />
          ))}
          <Pressable
            style={[u.row, { marginBottom: 20 }]}
            onPress={() =>
              setEdit({ ...blank, ...edit, primary: !(edit.primary ?? true) })
            }
          >
            <T>Use as default address</T>
            <T style={{ color: C.blue }}>
              {(edit.primary ?? true) ? "☑" : "☐"}
            </T>
          </Pressable>
          <Button
            title="Save address"
            disabled={busy}
            onPress={() =>
              run(async () => {
                await api(
                  "/addresses" + (edit.id ? "/" + edit.id : ""),
                  edit.id ? "PUT" : "POST",
                  { ...blank, ...edit },
                );
                setEdit(null);
                await load();
                await refresh();
                notify("Address saved");
              })
            }
          />
          <Button
            title="Back to addresses"
            outline
            onPress={() => setEdit(null)}
            style={{ marginTop: 12 }}
          />
        </>
      ) : (
        <>
          {rows === null ? (
            <Busy />
          ) : (
            rows.map((a) => (
              <View key={a.id} style={u.card}>
                <View style={u.row}>
                  <T bold>{a.label}</T>
                  {a.primary && (
                    <T style={{ fontSize: 10, color: C.green }}>DEFAULT</T>
                  )}
                </View>
                <T style={{ lineHeight: 23, marginVertical: 10 }}>
                  {a.name} · {a.phone}
                  {"\n"}
                  {a.line1}, {a.line2}
                  {"\n"}
                  {a.city}, {a.state} {a.pincode}
                </T>
                <View style={u.row}>
                  <Pressable onPress={() => setEdit(a)}>
                    <T bold style={{ color: C.blue }}>
                      Edit
                    </T>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      confirmAction("Remove this saved address?", () =>
                        run(async () => {
                          await api("/addresses/" + a.id, "DELETE");
                          await load();
                          await refresh();
                        }),
                      )
                    }
                  >
                    <T style={{ color: "#bb4b53" }}>Remove</T>
                  </Pressable>
                </View>
                {params?.select && (
                  <Button
                    title="Deliver here"
                    onPress={() => go("cart", { addressId: a.id })}
                    style={{ marginTop: 16 }}
                  />
                )}
              </View>
            ))
          )}
          <Button
            title="+ Add new address"
            outline
            onPress={() => setEdit(blank)}
          />
        </>
      )}
    </View>
  );
}
export function OrderDetail({ params, go, run, busy, refresh, notify }: Props) {
  const [order, setOrder] = useState<Row | null>(null);
  useEffect(() => {
    run(async () => setOrder(await api("/orders/" + params.id)));
  }, [params.id]);
  if (!order) return <Busy />;
  return (
    <View style={{ padding: 18 }}>
      <View style={u.card}>
        <T bold style={{ fontSize: 18, color: C.blue }}>
          {title(order.status)}
        </T>
        <T style={{ marginTop: 8 }}>{order.id}</T>
        <T style={u.muted}>{new Date(order.createdAt).toLocaleString()}</T>
        <View style={u.line} />
        {order.timeline.map((t: Row, i: number) => (
          <T key={i} style={{ lineHeight: 30, fontSize: 12 }}>
            ● {title(t.status)} · {new Date(t.at).toLocaleDateString()}
          </T>
        ))}
      </View>
      <View style={u.card}>
        {order.items.map((p: Row) => (
          <View style={[u.row, { marginBottom: 15 }]} key={p.id}>
            <T style={{ fontSize: 26 }}>{p.icon}</T>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 12 }}>{p.name}</T>
              <T style={u.muted}>
                {p.quantity} × {money(p.price)}
              </T>
            </View>
            <T bold>{money(p.price * p.quantity)}</T>
          </View>
        ))}
        <View style={u.line} />
        {[
          ["Item total", order.subtotal],
          ["Discount", -order.discount],
          ["Delivery", order.deliveryFee],
          ["Total paid / due", order.total],
        ].map(([k, v]) => (
          <View key={k} style={[u.row, { marginBottom: 10 }]}>
            <T>{k}</T>
            <T bold>{money(v as number)}</T>
          </View>
        ))}
      </View>
      <View style={u.card}>
        <T bold>Delivery address</T>
        <T style={{ lineHeight: 23, marginTop: 12 }}>
          {order.address?.name}
          {"\n"}
          {order.address?.line1}, {order.address?.city}
          {"\n"}
          {order.address?.pincode}
        </T>
        <T style={[u.muted, { marginTop: 13 }]}>
          Payment: {order.paymentMethod} · {order.paymentStatus}
        </T>
        {order.deliveryDueAt && (
          <T style={[u.muted, { marginTop: 10 }]}>
            Delivery due: {new Date(order.deliveryDueAt).toLocaleString()}
          </T>
        )}
        {order.cancellationPolicy && (
          <T style={[u.muted, { marginTop: 10 }]}>{order.cancellationPolicy}</T>
        )}
      </View>
      <Button
        title="Buy these items again"
        disabled={busy}
        onPress={() =>
          confirmAction(
            "Replace your current cart with the available items from this order?",
            () =>
              run(async () => {
                await api("/orders/" + order.id + "/reorder", "POST");
                await refresh();
                go("cart");
              }),
          )
        }
      />
      <Button
        title="Get help with this order"
        outline
        style={{ marginTop: 12 }}
        onPress={() => go("support", { orderId: order.id })}
      />
      {["placed", "confirmed", "packed"].includes(order.status) && (
        <Button
          title="Cancel order"
          outline
          disabled={busy}
          style={{ marginTop: 12 }}
          onPress={() =>
            confirmAction(
              order.paymentStatus === "paid"
                ? "Cancel this order? The historical demo payment will return to your demo wallet."
                : "Cancel this order before dispatch? No payment has been collected.",
              () =>
                run(async () => {
                  setOrder(
                    await api("/orders/" + order.id + "/cancel", "POST", {
                      reason: "Cancelled by customer",
                    }),
                  );
                  await refresh();
                  notify("Order cancelled");
                }),
            )
          }
        />
      )}
    </View>
  );
}
export function Orders({ go, run, refresh, params }: Props) {
  const [orders, setOrders] = useState<Row[] | null>(null);
  useEffect(() => {
    run(async () => setOrders(await api("/orders")));
  }, []);
  return (
    <View style={{ padding: 18 }}>
      {orders === null ? (
        <Busy />
      ) : !orders.length ? (
        <Empty
          title="Your first order starts here"
          body="Find everything your shop needs, at wholesale prices."
          action={<Button title="Start shopping" onPress={() => go("home")} />}
        />
      ) : (
        orders.map((o) => (
          <Pressable
            style={u.card}
            key={o.id}
            onPress={() => go("order", { id: o.id })}
          >
            <View style={u.row}>
              <T bold>{o.id}</T>
              <T
                bold
                style={{
                  fontSize: 11,
                  color: o.status === "cancelled" ? "#bc4953" : C.green,
                }}
              >
                {title(o.status)}
              </T>
            </View>
            <T style={[u.muted, { marginTop: 8 }]}>
              {new Date(o.createdAt).toLocaleDateString()} · {o.items.length}{" "}
              products
            </T>
            <View style={{ flexDirection: "row", gap: 10, marginVertical: 16 }}>
              {o.items.slice(0, 5).map((p: Row) => (
                <T key={p.id} style={{ fontSize: 27 }}>
                  {p.icon}
                </T>
              ))}
            </View>
            <View style={u.row}>
              <T bold>{money(o.total)}</T>
              <T style={{ color: C.blue, fontSize: 12 }}>View order →</T>
            </View>
            {params?.reorder && (
              <Button
                title="Reorder"
                outline
                style={{ marginTop: 15 }}
                onPress={() =>
                  confirmAction(
                    "Replace your cart with available items from this order?",
                    () =>
                      run(async () => {
                        await api("/orders/" + o.id + "/reorder", "POST");
                        await refresh();
                        go("cart");
                      }),
                  )
                }
              />
            )}
          </Pressable>
        ))
      )}
    </View>
  );
}
export function Wallet({ run, busy, refresh }: Props) {
  const [wallet, setWallet] = useState<any>(null);
  const load = async () => setWallet(await api("/wallet"));
  useEffect(() => {
    run(load);
  }, []);
  if (!wallet) return <Busy />;
  return (
    <View style={{ padding: 18 }}>
      <View style={[u.card, { backgroundColor: C.blue, padding: 25 }]}>
        <T style={{ color: "#c4d8f5", fontSize: 12 }}>KIRANA QUICK WALLET</T>
        <T bold style={{ fontSize: 38, color: "white", marginVertical: 18 }}>
          {money(wallet.balance)}
        </T>
        <T style={{ color: "#d8e5f8", fontSize: 12 }}>
          Historical demo balance
        </T>
      </View>
      <T style={[u.muted, { marginTop: 10, textAlign: "center" }]}>
        Historical demo balance only. Wallet payments and top-ups are disabled
        during the COD pilot.
      </T>
      <T bold style={u.heading}>
        Transaction history
      </T>
      {wallet.transactions.map((l: Row) => (
        <View key={l.id} style={[u.card, u.row]}>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 12 }}>{l.reason}</T>
            <T style={u.muted}>{new Date(l.createdAt).toLocaleDateString()}</T>
          </View>
          <T bold style={{ color: l.amount > 0 ? C.green : C.ink }}>
            {l.amount > 0 ? "+" : ""}
            {money(l.amount)}
          </T>
        </View>
      ))}
    </View>
  );
}
export function Support({ run, busy, params, notify }: Props) {
  const [tickets, setTickets] = useState<Row[]>([]),
    [current, setCurrent] = useState<Row | null>(null),
    [subject, setSubject] = useState(
      params?.orderId ? "Order " + params.orderId : "",
    ),
    [message, setMessage] = useState(""),
    [creating, setCreating] = useState(!!params?.orderId);
  const load = async () => setTickets(await api("/tickets"));
  useEffect(() => {
    run(load);
  }, []);
  return (
    <View style={{ padding: 18 }}>
      {current ? (
        <>
          <Button
            title="← All conversations"
            outline
            onPress={() => setCurrent(null)}
          />
          <T bold style={u.heading}>
            {current.subject}
          </T>
          {current.messages.map((m: Row) => (
            <View
              key={m.id}
              style={[
                u.card,
                {
                  backgroundColor: m.role === "support" ? "#e9f1ff" : "white",
                  marginLeft: m.role === "support" ? 30 : 0,
                  marginRight: m.role === "customer" ? 30 : 0,
                },
              ]}
            >
              <T style={[u.muted, { marginBottom: 9 }]}>
                {m.role === "support" ? "Kirana Quick Support" : "You"}
              </T>
              <T style={{ lineHeight: 22 }}>{m.text}</T>
            </View>
          ))}
          <Input
            label="Your message"
            value={message}
            onChangeText={setMessage}
            multiline
          />
          <Button
            title="Send message"
            disabled={busy || !message.trim()}
            onPress={() =>
              run(async () => {
                setCurrent(
                  await api("/tickets/" + current.id + "/messages", "POST", {
                    message,
                  }),
                );
                setMessage("");
              })
            }
          />
          <Button
            title="Refresh replies"
            outline
            style={{ marginTop: 12 }}
            onPress={() =>
              run(async () => setCurrent(await api("/tickets/" + current.id)))
            }
          />
        </>
      ) : creating ? (
        <>
          <Input label="Subject" value={subject} onChangeText={setSubject} />
          <Input
            label="How can we help?"
            value={message}
            onChangeText={setMessage}
            multiline
            style={{ height: 140, textAlignVertical: "top" }}
          />
          <Button
            title="Start conversation"
            disabled={busy || !subject.trim() || !message.trim()}
            onPress={() =>
              run(async () => {
                setCurrent(
                  await api("/tickets", "POST", {
                    subject,
                    message,
                    orderId: params?.orderId,
                  }),
                );
                setMessage("");
                setCreating(false);
                await load();
                notify("Your message has been sent");
              })
            }
          />
        </>
      ) : (
        <>
          <View style={u.card}>
            <T bold style={{ fontSize: 21 }}>
              We're here to help.
            </T>
            <T style={{ lineHeight: 23, marginVertical: 13, color: C.muted }}>
              Questions about an order, a product or your account? Talk to your
              store support team.
            </T>
            <Button
              title="Start a conversation"
              onPress={() => setCreating(true)}
            />
          </View>
          {tickets.map((t) => (
            <Pressable style={u.card} key={t.id} onPress={() => setCurrent(t)}>
              <View style={u.row}>
                <T bold>{t.subject}</T>
                <T style={{ fontSize: 10, color: C.blue }}>{title(t.status)}</T>
              </View>
              <T style={[u.muted, { marginTop: 10 }]}>
                {t.messages.at(-1)?.text}
              </T>
            </Pressable>
          ))}
        </>
      )}
    </View>
  );
}
export function EditProfile({ run, busy, refresh, notify }: Props) {
  const [user, setUser] = useState<any>(null);
  useEffect(() => {
    run(async () => setUser(await api("/me")));
  }, []);
  return user ? (
    <View style={{ padding: 18 }}>
      {["name", "businessName", "email"].map((k) => (
        <Input
          key={k}
          label={title(k.replace("Name", " name"))}
          value={user[k] || ""}
          onChangeText={(v: string) => setUser({ ...user, [k]: v })}
        />
      ))}
      <Input label="Phone number" value={user.phone} editable={false} />
      <Button
        title="Save profile"
        disabled={busy}
        onPress={() =>
          run(async () => {
            await api("/me", "PATCH", user);
            await refresh();
            notify("Profile updated");
          })
        }
      />
    </View>
  ) : (
    <Busy />
  );
}
export function RequestProduct({ run, busy, notify, go }: Props) {
  const [name, setName] = useState(""),
    [quantity, setQuantity] = useState("1"),
    [notes, setNotes] = useState("");
  return (
    <View style={{ padding: 18 }}>
      <T style={{ lineHeight: 23, marginBottom: 25 }}>
        Can't find a product? Tell us what your store needs.
      </T>
      <Input label="Product name" value={name} onChangeText={setName} />
      <Input
        label="Quantity"
        value={quantity}
        onChangeText={setQuantity}
        keyboardType="number-pad"
      />
      <Input label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button
        title="Send request"
        disabled={busy || !name.trim()}
        onPress={() =>
          run(async () => {
            await api("/product-requests", "POST", {
              name,
              quantity: Number(quantity),
              notes,
            });
            notify("Product request sent");
            go("home");
          })
        }
      />
    </View>
  );
}
export function ContentPage({ params, run }: Props) {
  const [page, setPage] = useState<any>(null);
  useEffect(() => {
    run(async () => setPage(await api("/pages/" + params.id)));
  }, [params.id]);
  return page ? (
    <View style={{ padding: 24 }}>
      <T bold style={u.heading}>
        {page.title}
      </T>
      <T style={{ lineHeight: 25 }}>{page.body}</T>
    </View>
  ) : (
    <Busy />
  );
}
export function Verification({ run, busy, notify }: Props) {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    run(async () => setData(await api("/verification")));
  }, []);
  if (!data) return <Busy />;
  return (
    <View style={{ padding: 18 }}>
      <View style={u.card}>
        <T bold style={{ fontSize: 20 }}>
          Shop verification
        </T>
        <T style={{ color: C.blue, marginVertical: 15 }}>
          Status: {title(data.status)}
        </T>
        <T style={{ fontSize: 12, lineHeight: 21, color: C.muted }}>
          Local demo review. Use a sample document reference; do not enter
          actual identity documents in this demo.
        </T>
        {data.note && <T style={{ marginTop: 12 }}>Review note: {data.note}</T>}
      </View>
      {["businessName", "shopAddress", "gstNumber", "documentReference"].map(
        (k) => (
          <Input
            key={k}
            label={
              title(k.replace(/([A-Z])/g, " $1")) +
              (k === "gstNumber" ? " (optional)" : "")
            }
            value={data[k] || ""}
            onChangeText={(v: string) => setData({ ...data, [k]: v })}
            editable={data.status !== "approved"}
          />
        ),
      )}
      <Button
        title="Submit for review"
        disabled={busy || data.status === "approved"}
        onPress={() =>
          run(async () => {
            setData(await api("/verification", "POST", data));
            notify("Shop details submitted to your admin");
          })
        }
      />
    </View>
  );
}
export function Referrals({ run, busy, notify }: Props) {
  const [data, setData] = useState<any>(null),
    [code, setCode] = useState("");
  const load = async () => setData(await api("/referrals"));
  useEffect(() => {
    run(load);
  }, []);
  if (!data) return <Busy />;
  return (
    <View style={{ padding: 18 }}>
      <View
        style={[
          u.card,
          { backgroundColor: "#eee5fa", alignItems: "center", padding: 28 },
        ]}
      >
        <T style={{ fontSize: 50 }}>🎁</T>
        <T bold style={{ fontSize: 25, marginVertical: 15 }}>
          Refer & Earn
        </T>
        <T style={{ textAlign: "center", lineHeight: 24 }}>
          Invite another store. Both stores can earn {money(data.reward)} demo
          credit after their first delivered order and admin approval.
        </T>
        <T
          bold
          style={{
            fontSize: 27,
            color: C.purple,
            marginTop: 25,
            letterSpacing: 3,
          }}
        >
          {data.code}
        </T>
      </View>
      <Button
        title="Share your referral code"
        onPress={() => {
          void Share.share({
            message:
              "Join Kirana Quick! Use my referral code " + data.code + ".",
          });
        }}
      />
      {data.applied ? (
        <T style={{ marginVertical: 25, color: C.green }}>
          Referral applied · {data.applied.status}
        </T>
      ) : (
        <View style={[u.card, { marginTop: 25 }]}>
          <Input
            label="Have a referral code?"
            value={code}
            onChangeText={setCode}
            autoCapitalize="characters"
          />
          <Button
            title="Apply referral code"
            disabled={busy || !code}
            outline
            onPress={() =>
              run(async () => {
                await api("/referrals", "POST", { code });
                await load();
                notify("Referral code applied");
              })
            }
          />
        </View>
      )}
      <T bold style={u.heading}>
        Your referrals
      </T>
      {data.referred.length ? (
        data.referred.map((r: Row) => (
          <View key={r.id} style={[u.card, u.row]}>
            <T>{new Date(r.createdAt).toLocaleDateString()}</T>
            <T style={{ color: C.blue }}>{title(r.status)}</T>
          </View>
        ))
      ) : (
        <T style={u.muted}>Your invited stores will appear here.</T>
      )}
    </View>
  );
}
export function Notifications({ run }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    run(async () => setRows(await api("/notifications")));
  }, []);
  return (
    <View style={{ padding: 18 }}>
      {rows.map((r) => (
        <View key={r.id} style={u.card}>
          <T bold>{r.title}</T>
          <T style={{ lineHeight: 23, marginTop: 12, color: C.muted }}>
            {r.body}
          </T>
        </View>
      ))}
    </View>
  );
}

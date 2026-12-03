import { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { DateField } from '@/components/date-field';
import { ActionButton, AppInput, Card, EmptyState, IconButton, LoadingView, Screen, ScreenHeader, SectionHeader } from '@/components/ui';
import { calendarRepository, eventRepository } from '@/data/repositories';
import type { CalendarItem } from '@/data/types';
import { useDataVersion } from '@/providers/data-version-provider';
import { useLanguage } from '@/providers/language-provider';
import { useAppTheme } from '@/theme/theme';
import {
  dateKeysBetween,
  endOfWeek,
  fromDateKey,
  isValidDateKey,
  monthCalendarRange,
  shiftMonth,
  startOfWeek,
  toDateKey,
} from '@/utils/date';

const EVENT_COLORS = ['#8B5CF6', '#6366F1', '#3B82F6', '#14B8A6', '#22C55E', '#F97316', '#EC4899', '#EF4444'] as const;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

type CalendarMode = 'agenda' | 'week' | 'month';

export default function CalendarScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useAppTheme();
  const { locale, t } = useLanguage();
  const { refresh, version } = useDataVersion();
  const [mode, setMode] = useState<CalendarMode>('agenda');
  const [anchor, setAnchor] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => toDateKey(new Date()));
  const [items, setItems] = useState<CalendarItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Event modal state
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [eventNotes, setEventNotes] = useState('');
  const [eventDate, setEventDate] = useState(() => toDateKey(new Date()));
  const [eventAllDay, setEventAllDay] = useState(false);
  const [eventStartTime, setEventStartTime] = useState('09:00');
  const [eventEndTime, setEventEndTime] = useState('10:00');
  const [eventColor, setEventColor] = useState<string>(EVENT_COLORS[0]);
  const [eventError, setEventError] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);

  const range = useMemo(() => {
    if (mode === 'week') return { start: startOfWeek(anchor), end: endOfWeek(anchor) };
    if (mode === 'month') return monthCalendarRange(anchor);
    return {
      start: new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12),
      end: new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0, 12),
    };
  }, [anchor, mode]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    calendarRepository.listRange(db, toDateKey(range.start), toDateKey(range.end))
      .then((nextItems) => { if (active) setItems(nextItems); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, range.end, range.start, version]);

  const itemsByDate = useMemo(() => {
    const groups = new Map<string, CalendarItem[]>();
    for (const item of items) groups.set(item.date, [...(groups.get(item.date) ?? []), item]);
    return groups;
  }, [items]);

  const periodLabel = mode === 'week'
    ? `${range.start.toLocaleDateString(locale, { day: 'numeric', month: 'short' })} – ${range.end.toLocaleDateString(locale, { day: 'numeric', month: 'short' })}`
    : anchor.toLocaleDateString(locale, { month: 'long', year: 'numeric' });

  function changeMode(nextMode: CalendarMode) {
    setMode(nextMode);
    setAnchor(fromDateKey(selectedDate));
  }

  function navigate(amount: -1 | 1) {
    if (mode === 'week') {
      const next = new Date(anchor);
      next.setDate(next.getDate() + (amount * 7));
      setAnchor(next);
      setSelectedDate(toDateKey(startOfWeek(next)));
      return;
    }
    const next = shiftMonth(anchor, amount);
    setAnchor(next);
    setSelectedDate(toDateKey(next));
  }

  function openNewEvent() {
    setEditingEventId(null);
    setEventTitle('');
    setEventNotes('');
    setEventDate(selectedDate);
    setEventAllDay(false);
    setEventStartTime('09:00');
    setEventEndTime('10:00');
    setEventColor(EVENT_COLORS[0]);
    setEventError('');
    setEventModalOpen(true);
  }

  async function openEditEvent(eventId: string) {
    const existing = await eventRepository.getById(db, eventId);
    if (!existing) return;
    setEditingEventId(existing.id);
    setEventTitle(existing.title);
    setEventNotes(existing.description ?? '');
    setEventDate(existing.date);
    setEventAllDay(existing.allDay);
    setEventStartTime(existing.startTime ?? '09:00');
    setEventEndTime(existing.endTime ?? '10:00');
    setEventColor(existing.color);
    setEventError('');
    setEventModalOpen(true);
  }

  async function saveEvent() {
    if (!eventTitle.trim() || savingEvent) return;
    if (!isValidDateKey(eventDate.trim())) {
      setEventError(t('invalidDate'));
      return;
    }
    if (!eventAllDay && (!TIME_RE.test(eventStartTime.trim()) || !TIME_RE.test(eventEndTime.trim()))) {
      setEventError(t('eventInvalidTime'));
      return;
    }
    setSavingEvent(true);
    try {
      const draft = {
        title: eventTitle.trim(),
        description: eventNotes.trim() || null,
        date: eventDate.trim(),
        startTime: eventAllDay ? null : eventStartTime.trim(),
        endTime: eventAllDay ? null : eventEndTime.trim(),
        allDay: eventAllDay,
        color: eventColor,
      };
      if (editingEventId) await eventRepository.update(db, editingEventId, draft);
      else await eventRepository.create(db, draft);
      setEventModalOpen(false);
      refresh();
    } catch {
      setEventError(t('errorGeneric'));
    } finally {
      setSavingEvent(false);
    }
  }

  function confirmDeleteEvent() {
    if (!editingEventId) return;
    Alert.alert(t('delete'), t('eventDeleteConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          void eventRepository.remove(db, editingEventId).then(() => {
            setEventModalOpen(false);
            refresh();
          });
        },
      },
    ]);
  }

  return (
    <Screen>
      <ScreenHeader
        action={<IconButton icon="add" label={t('newEvent')} onPress={openNewEvent} />}
        subtitle={t('calendarSubtitle')}
        title={t('calendarTitle')}
      />

      <View style={[styles.modeSelector, { backgroundColor: theme.surfaceRaised, borderColor: theme.border }]}>
        <ModeButton active={mode === 'agenda'} label={t('calendarAgenda')} onPress={() => changeMode('agenda')} />
        <ModeButton active={mode === 'week'} label={t('calendarWeek')} onPress={() => changeMode('week')} />
        <ModeButton active={mode === 'month'} label={t('calendarMonth')} onPress={() => changeMode('month')} />
      </View>

      <View style={styles.navigation}>
        <IconButton icon="chevron-back" label={t('calendarTitle')} onPress={() => navigate(-1)} />
        <Text style={[styles.period, { color: theme.text }]}>{periodLabel}</Text>
        <IconButton icon="chevron-forward" label={t('calendarTitle')} onPress={() => navigate(1)} />
      </View>

      {loading ? <LoadingView /> : mode === 'agenda' ? (
        <AgendaView
          items={items}
          locale={locale}
          onOpenEvent={(id) => { void openEditEvent(id); }}
          onOpenTask={(id) => router.push(`/task/${id}`)}
        />
      ) : mode === 'week' ? (
        <WeekView
          end={range.end}
          itemsByDate={itemsByDate}
          locale={locale}
          onOpenEvent={(id) => { void openEditEvent(id); }}
          onOpenTask={(id) => router.push(`/task/${id}`)}
          onSelect={setSelectedDate}
          selectedDate={selectedDate}
          start={range.start}
        />
      ) : (
        <MonthView
          anchor={anchor}
          end={range.end}
          itemsByDate={itemsByDate}
          locale={locale}
          onOpenEvent={(id) => { void openEditEvent(id); }}
          onOpenTask={(id) => router.push(`/task/${id}`)}
          onSelect={setSelectedDate}
          selectedDate={selectedDate}
          start={range.start}
        />
      )}

      <Modal animationType="fade" onRequestClose={() => setEventModalOpen(false)} transparent visible={eventModalOpen}>
        <View style={[styles.modalBackdrop, { backgroundColor: theme.scrim }]}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                {editingEventId ? t('editEvent') : t('newEvent')}
              </Text>
              <IconButton icon="close" label={t('cancel')} onPress={() => setEventModalOpen(false)} />
            </View>

            <AppInput
              onChangeText={(value) => { setEventTitle(value); setEventError(''); }}
              placeholder={t('eventTitlePlaceholder')}
              value={eventTitle}
            />
            <DateField label={t('dueDate')} onChange={(value) => { setEventDate(value ?? ''); setEventError(''); }} value={eventDate} />

            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: theme.text }]}>{t('eventAllDay')}</Text>
              <Switch onValueChange={setEventAllDay} thumbColor="#FFFFFF" trackColor={{ false: theme.border, true: theme.accent }} value={eventAllDay} />
            </View>

            {!eventAllDay ? (
              <View style={styles.timeRow}>
                <View style={styles.flex}>
                  <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{t('eventStartTime')}</Text>
                  <AppInput onChangeText={(v) => { setEventStartTime(v); setEventError(''); }} placeholder="09:00" value={eventStartTime} />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{t('eventEndTime')}</Text>
                  <AppInput onChangeText={(v) => { setEventEndTime(v); setEventError(''); }} placeholder="10:00" value={eventEndTime} />
                </View>
              </View>
            ) : null}

            <AppInput
              multiline
              onChangeText={setEventNotes}
              placeholder={t('eventNotesPlaceholder')}
              style={styles.notesInput}
              value={eventNotes}
            />

            <View style={styles.colorRow}>
              {EVENT_COLORS.map((color) => (
                <Pressable
                  key={color}
                  onPress={() => setEventColor(color)}
                  style={[styles.colorSwatch, { backgroundColor: color, borderColor: eventColor === color ? theme.text : 'transparent' }]}
                />
              ))}
            </View>

            {eventError ? <Text style={[styles.errorText, { color: theme.danger }]}>{eventError}</Text> : null}

            <View style={styles.modalActions}>
              {editingEventId ? (
                <ActionButton icon="trash-outline" kind="danger" label={t('delete')} onPress={confirmDeleteEvent} />
              ) : null}
              <View style={styles.flex}>
                <ActionButton disabled={!eventTitle.trim() || savingEvent} label={t('save')} onPress={() => { void saveEvent(); }} />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function AgendaView({ items, locale, onOpenTask, onOpenEvent }: { items: CalendarItem[]; locale: string; onOpenTask: (id: string) => void; onOpenEvent: (id: string) => void }) {
  const { t } = useLanguage();
  const groups = useMemo(() => {
    const result = new Map<string, CalendarItem[]>();
    for (const item of items) result.set(item.date, [...(result.get(item.date) ?? []), item]);
    return [...result.entries()];
  }, [items]);
  if (groups.length === 0) return <EmptyState text={t('calendarEmpty')} />;
  return (
    <View style={styles.agendaList}>
      {groups.map(([date, dayItems]) => (
        <View key={date} style={styles.dayGroup}>
          <SectionHeader title={fromDateKey(date).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' })} />
          <DayItems items={dayItems} onOpenEvent={onOpenEvent} onOpenTask={onOpenTask} />
        </View>
      ))}
    </View>
  );
}

function WeekView({ start, end, selectedDate, itemsByDate, locale, onSelect, onOpenTask, onOpenEvent }: CalendarGridProps) {
  const theme = useAppTheme();
  const { t } = useLanguage();
  const days = dateKeysBetween(start, end);
  const selectedItems = itemsByDate.get(selectedDate) ?? [];
  return (
    <View style={styles.calendarContent}>
      <View style={[styles.weekRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {days.map((date) => {
          const day = fromDateKey(date);
          const active = date === selectedDate;
          return (
            <Pressable key={date} onPress={() => onSelect(date)} style={[styles.weekDay, active && { backgroundColor: theme.accent }]}>
              <Text style={[styles.weekday, { color: active ? '#FFFFFF' : theme.textMuted }]}>{day.toLocaleDateString(locale, { weekday: 'narrow' })}</Text>
              <Text style={[styles.dayNumber, { color: active ? '#FFFFFF' : theme.text }]}>{day.getDate()}</Text>
              <View style={styles.dots}><DayDots count={(itemsByDate.get(date) ?? []).length} active={active} /></View>
            </Pressable>
          );
        })}
      </View>
      <SectionHeader count={selectedItems.length} title={fromDateKey(selectedDate).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })} />
      {selectedItems.length === 0 ? <EmptyState text={t('calendarDayEmpty')} /> : <DayItems items={selectedItems} onOpenEvent={onOpenEvent} onOpenTask={onOpenTask} />}
    </View>
  );
}

function MonthView({ start, end, selectedDate, itemsByDate, locale, anchor, onSelect, onOpenTask, onOpenEvent }: CalendarGridProps & { anchor: Date }) {
  const theme = useAppTheme();
  const { t } = useLanguage();
  const days = dateKeysBetween(start, end);
  const weekDays = dateKeysBetween(startOfWeek(new Date(2026, 0, 5, 12)), endOfWeek(new Date(2026, 0, 5, 12)));
  const selectedItems = itemsByDate.get(selectedDate) ?? [];
  return (
    <View style={styles.calendarContent}>
      <View style={styles.monthWeekdays}>
        {weekDays.map((date) => <Text key={date} style={[styles.monthWeekday, { color: theme.textMuted }]}>{fromDateKey(date).toLocaleDateString(locale, { weekday: 'narrow' })}</Text>)}
      </View>
      <View style={[styles.monthGrid, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {days.map((date) => {
          const day = fromDateKey(date);
          const active = date === selectedDate;
          const inMonth = day.getMonth() === anchor.getMonth();
          return (
            <Pressable key={date} onPress={() => onSelect(date)} style={[styles.monthCell, active && { backgroundColor: theme.accent }]}> 
              <Text style={[styles.monthDayNumber, { color: active ? '#FFFFFF' : inMonth ? theme.text : theme.textMuted, opacity: inMonth || active ? 1 : 0.45 }]}>{day.getDate()}</Text>
              <View style={styles.dots}><DayDots count={(itemsByDate.get(date) ?? []).length} active={active} /></View>
            </Pressable>
          );
        })}
      </View>
      <SectionHeader count={selectedItems.length} title={fromDateKey(selectedDate).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })} />
      {selectedItems.length === 0 ? <EmptyState text={t('calendarDayEmpty')} /> : <DayItems items={selectedItems} onOpenEvent={onOpenEvent} onOpenTask={onOpenTask} />}
    </View>
  );
}

interface CalendarGridProps {
  start: Date;
  end: Date;
  selectedDate: string;
  itemsByDate: Map<string, CalendarItem[]>;
  locale: string;
  onSelect: (date: string) => void;
  onOpenTask: (id: string) => void;
  onOpenEvent: (id: string) => void;
}

function DayDots({ count, active }: { count: number; active: boolean }) {
  return <>{Array.from({ length: Math.min(count, 3) }, (_, index) => <View key={index} style={[styles.dot, { backgroundColor: active ? '#FFFFFF' : '#6D5EF7' }]} />)}</>;
}

function formatEventTime(item: CalendarItem, allDayLabel: string): string {
  if (item.allDay) return allDayLabel;
  const start = item.startAt?.slice(11, 16);
  const end = item.endAt?.slice(11, 16);
  if (start && end && start !== end) return `${start}–${end}`;
  return start ?? allDayLabel;
}

function DayItems({ items, onOpenTask, onOpenEvent }: { items: CalendarItem[]; onOpenTask: (id: string) => void; onOpenEvent: (id: string) => void }) {
  const theme = useAppTheme();
  const { t } = useLanguage();
  return (
    <View style={styles.itemList}>
      {items.map((item) => (
        <Pressable
          key={`${item.kind}-${item.id}`}
          onPress={() => (item.kind === 'task' ? onOpenTask(item.id) : onOpenEvent(item.id))}
        >
          <Card style={styles.calendarCard}>
            <View style={[styles.marker, { backgroundColor: item.color }]} />
            <View style={[styles.itemIcon, { backgroundColor: `${item.color}20` }]}>
              <Ionicons color={item.color} name={item.kind === 'task' ? 'checkbox-outline' : 'calendar-outline'} size={18} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.itemTitle, item.completed && styles.completed, { color: item.completed ? theme.textMuted : theme.text }]}>{item.title}</Text>
              <Text style={[styles.kind, { color: theme.textMuted }]}>
                {item.kind === 'task' ? t('task') : `${t('eventKind')} · ${formatEventTime(item, t('eventAllDay'))}`}
              </Text>
            </View>
            <Ionicons color={theme.border} name="chevron-forward" size={16} />
          </Card>
        </Pressable>
      ))}
    </View>
  );
}

function ModeButton({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  const theme = useAppTheme();
  return (
    <Pressable onPress={onPress} style={[styles.modeButton, active && { backgroundColor: theme.accentSurfaceStrong }]}>
      <Text style={[styles.modeText, { color: active ? theme.accentSoft : theme.textMuted }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  modeSelector: { borderRadius: 18, borderWidth: 1, flexDirection: 'row', padding: 4 },
  modeButton: { alignItems: 'center', borderRadius: 14, flex: 1, minHeight: 44, justifyContent: 'center' },
  modeText: { fontSize: 12, fontWeight: '800' },
  navigation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  period: { flex: 1, fontSize: 16, fontWeight: '800', textAlign: 'center', textTransform: 'capitalize' },
  agendaList: { gap: 18 },
  dayGroup: { gap: 8 },
  itemList: { gap: 8 },
  calendarContent: { gap: 14 },
  weekRow: { borderRadius: 24, borderWidth: 1, flexDirection: 'row', overflow: 'hidden', padding: 6 },
  weekDay: { alignItems: 'center', borderRadius: 16, flex: 1, minHeight: 78, paddingVertical: 9 },
  weekday: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  dayNumber: { fontSize: 17, fontWeight: '800', marginTop: 5 },
  dots: { flexDirection: 'row', gap: 2, height: 5, justifyContent: 'center', marginTop: 6 },
  dot: { borderRadius: 2, height: 4, width: 4 },
  monthWeekdays: { flexDirection: 'row' },
  monthWeekday: { fontSize: 10, fontWeight: '800', textAlign: 'center', width: '14.2857%' },
  monthGrid: { borderRadius: 24, borderWidth: 1, flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden', padding: 6 },
  monthCell: { alignItems: 'center', borderRadius: 14, height: 53, justifyContent: 'center', width: '14.2857%' },
  monthDayNumber: { fontSize: 13, fontWeight: '700' },
  calendarCard: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 14 },
  marker: { alignSelf: 'stretch', width: 4, borderRadius: 4 },
  itemIcon: { alignItems: 'center', borderRadius: 13, height: 38, justifyContent: 'center', width: 38 },
  itemTitle: { fontSize: 15, fontWeight: '700' },
  completed: { textDecorationLine: 'line-through' },
  kind: { fontSize: 11, marginTop: 3 },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 18 },
  modalSheet: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { fontSize: 14, fontWeight: '700' },
  timeRow: { flexDirection: 'row', gap: 10 },
  fieldLabel: { fontSize: 11, fontWeight: '700', marginBottom: 4 },
  notesInput: { minHeight: 72, textAlignVertical: 'top' },
  colorRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', paddingVertical: 4 },
  colorSwatch: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  errorText: { fontSize: 12, fontWeight: '600' },
  modalActions: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 4 },
});

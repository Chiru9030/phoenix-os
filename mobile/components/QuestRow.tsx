import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, ChevronDown, ChevronRight, Play, Trash2 } from 'lucide-react-native';
import { HUD, MONO_FONT } from '../lib/theme';
import type { QuestRow as QuestItem } from '../lib/types';

interface QuestGroupProps {
  label: string;
  quests: QuestItem[];
  highlightEmber?: boolean;
  allowFocus: boolean;
  activeFocusQuestId: string | null;
  onComplete: (quest: QuestItem) => void;
  onFocus: (quest: QuestItem) => void;
  onDelete: (id: string) => void;
}

export function QuestGroup({
  label,
  quests,
  highlightEmber,
  allowFocus,
  activeFocusQuestId,
  onComplete,
  onFocus,
  onDelete,
}: QuestGroupProps) {
  if (quests.length === 0) return null;

  return (
    <View style={styles.groupBlock}>
      <Text style={styles.groupLabel}>{label}</Text>
      <View style={styles.groupList}>
        {quests.map((quest) => {
          const primaryTag = quest.tags[0]?.toUpperCase() || quest.quest_type.toUpperCase();
          const isFocusing = activeFocusQuestId === quest.id;
          const canDelete = quest.source === 'custom' || quest.source === 'ai';

          return (
            <View
              key={quest.id}
              style={[
                styles.questRow,
                highlightEmber && styles.questRowEmber,
                isFocusing && styles.questRowFocusing,
              ]}>
              <Pressable style={styles.checkbox} onPress={() => onComplete(quest)} hitSlop={6}>
                <View style={styles.checkboxInner} />
              </Pressable>

              <View style={styles.body}>
                <Text style={styles.title}>{quest.title}</Text>
                <View style={styles.metaRow}>
                  <View style={styles.tagPill}>
                    <Text style={styles.tagText}>{primaryTag}</Text>
                  </View>
                  <Text style={styles.xpBadge}>+{quest.xp_reward} XP</Text>

                  {allowFocus ? (
                    <Pressable
                      style={[styles.focusChip, isFocusing && styles.focusChipActive]}
                      onPress={() => onFocus(quest)}>
                      <Play size={11} color={isFocusing ? '#09090B' : HUD.ember} />
                      <Text
                        style={[
                          styles.focusChipText,
                          isFocusing && styles.focusChipTextActive,
                        ]}>
                        {isFocusing ? 'Active' : 'Focus'}
                      </Text>
                    </Pressable>
                  ) : null}

                  {canDelete ? (
                    <Pressable
                      style={styles.deleteBtn}
                      onPress={() => onDelete(quest.id)}
                      hitSlop={6}>
                      <Trash2 size={13} color={HUD.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

interface CompletedSectionProps {
  quests: QuestItem[];
  verifiedFocus: Record<string, number>;
  expanded: boolean;
  onToggle: () => void;
}

export function CompletedQuestsSection({
  quests,
  verifiedFocus,
  expanded,
  onToggle,
}: CompletedSectionProps) {
  if (quests.length === 0) return null;

  return (
    <View style={styles.completedBox}>
      <Pressable style={styles.completedToggle} onPress={onToggle}>
        {expanded ? (
          <ChevronDown size={15} color={HUD.textSecondary} />
        ) : (
          <ChevronRight size={15} color={HUD.textSecondary} />
        )}
        <Text style={styles.completedToggleText}>Completed ({quests.length})</Text>
      </Pressable>

      {expanded ? (
        <View style={styles.completedList}>
          {quests.map((q) => {
            const focusMins = verifiedFocus[q.id];
            return (
              <View key={q.id} style={styles.completedRow}>
                <View style={styles.completedCheck}>
                  <Check size={12} color="#09090B" />
                </View>
                <View style={styles.completedCol}>
                  <Text style={styles.completedTitle}>{q.title}</Text>
                  <View style={styles.completedBadges}>
                    <Text style={styles.completedXp}>+{q.xp_reward} XP</Text>
                    {focusMins ? (
                      <View style={styles.verifiedPill}>
                        <Text style={styles.verifiedPillText}>
                          Verified Focus · {focusMins}m
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  groupBlock: {
    gap: 8,
  },
  groupLabel: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: HUD.textMuted,
  },
  groupList: {
    gap: 8,
  },
  questRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 10,
    padding: 12,
  },
  questRowEmber: {
    borderLeftWidth: 3,
    borderLeftColor: HUD.ember,
  },
  questRowFocusing: {
    borderColor: HUD.emberBorder,
    backgroundColor: HUD.elevated,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: HUD.borderHover,
    backgroundColor: HUD.elevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxInner: {
    width: 8,
    height: 8,
  },
  body: {
    flex: 1,
    gap: 8,
  },
  title: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
    color: HUD.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagPill: {
    backgroundColor: HUD.elevated,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  tagText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '600',
    color: HUD.textSecondary,
  },
  xpBadge: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    color: HUD.ember,
    fontVariant: ['tabular-nums'],
  },
  focusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: HUD.emberSoft,
    borderWidth: 1,
    borderColor: HUD.emberBorder,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 'auto',
  },
  focusChipActive: {
    backgroundColor: HUD.ember,
    borderColor: HUD.ember,
  },
  focusChipText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    color: HUD.ember,
  },
  focusChipTextActive: {
    color: '#09090B',
  },
  deleteBtn: {
    padding: 3,
  },
  completedBox: {
    backgroundColor: HUD.card,
    borderWidth: 1,
    borderColor: HUD.border,
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  completedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  completedToggleText: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '600',
    color: HUD.textSecondary,
  },
  completedList: {
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: HUD.border,
    paddingTop: 10,
  },
  completedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  completedCheck: {
    width: 18,
    height: 18,
    borderRadius: 5,
    backgroundColor: HUD.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  completedCol: {
    flex: 1,
    gap: 4,
  },
  completedTitle: {
    fontSize: 14,
    color: HUD.textMuted,
    textDecorationLine: 'line-through',
  },
  completedBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  completedXp: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    color: HUD.textMuted,
  },
  verifiedPill: {
    backgroundColor: HUD.greenSoft,
    borderWidth: 1,
    borderColor: HUD.greenBorder,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  verifiedPillText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    color: HUD.green,
  },
});

<!--
  订单管理页
  功能：按状态筛选并展示全部订单（含菜品明细、送达时间、备注、金额、支付占位状态），
  按后端 6 态状态机执行接单、备货、配送、完成与取消操作。
  数据全部来自现有 FastAPI 管理端订单接口，本页只负责界面交互与状态管理。
-->
<template>
  <div class="order-page">
    <!-- 顶部筛选与刷新栏 -->
    <div class="toolbar">
      <div class="toolbar-left">
        <el-radio-group v-model="statusFilter" @change="loadOrders">
          <el-radio-button label="ALL">全部</el-radio-button>
          <el-radio-button
            v-for="item in STATUS_OPTIONS"
            :key="item.value"
            :label="item.value"
          >
            {{ item.label }}
          </el-radio-button>
        </el-radio-group>
      </div>
      <div class="toolbar-right">
        <el-button :loading="loading" @click="loadOrders">刷新</el-button>
      </div>
    </div>

    <!-- 订单表格 -->
    <el-card shadow="never" class="table-card">
      <el-table
        v-loading="loading"
        :data="orders"
        row-key="id"
        stripe
        empty-text="暂无订单"
        style="width: 100%"
      >
        <el-table-column label="订单号" width="160">
          <template #default="{ row }">#{{ row.order_no || row.id }}</template>
        </el-table-column>
        <el-table-column label="用户" width="100">
          <template #default="{ row }">用户 #{{ row.user_id }}</template>
        </el-table-column>
        <!-- 收货信息：下单时的地址快照，地址后续修改/删除不影响历史订单 -->
        <el-table-column label="收货信息" min-width="200">
          <template #default="{ row }">
            <template v-if="row.shipping_receiver || row.shipping_address">
              <div class="shipping-receiver">
                {{ row.shipping_receiver || '-' }}
                <span v-if="row.shipping_phone" class="shipping-phone">
                  {{ row.shipping_phone }}
                </span>
              </div>
              <div class="shipping-address">
                {{ row.shipping_address || '-' }}
              </div>
            </template>
            <span v-else class="muted">-</span>
          </template>
        </el-table-column>
        <el-table-column label="菜品明细" min-width="230">
          <template #default="{ row }">
            <div
              v-for="(item, index) in row.items"
              :key="item.id ?? index"
              class="order-item-line"
            >
              <span class="item-name">{{ item.dish_name }} ×{{ item.quantity }}</span>
              <span class="item-price">¥{{ formatMoney(item.unit_price) }}</span>
            </div>
            <div v-if="!row.items || row.items.length === 0" class="muted">-</div>
          </template>
        </el-table-column>
        <el-table-column label="合计金额" width="110">
          <template #default="{ row }">
            <span class="total-amount">¥{{ formatMoney(row.total_amount) }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="delivery_time"
          label="送达时间"
          min-width="150"
          show-overflow-tooltip
        />
        <el-table-column label="备注" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.remark || '-' }}</template>
        </el-table-column>
        <el-table-column label="拒单原因" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            <span v-if="row.cancel_reason" class="cancel-reason">
              {{ row.cancel_reason }}
            </span>
            <span v-else class="muted">-</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="95">
          <template #default="{ row }">
            <el-tag :type="statusMeta(row.status).tagType" size="small">
              {{ statusMeta(row.status).label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="支付状态" width="95">
          <template #default="{ row }">{{ payStatusLabel(row.pay_status) }}</template>
        </el-table-column>
        <el-table-column label="下单时间" width="165">
          <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="190" fixed="right">
          <template #default="{ row }">
            <template v-if="nextAction(row.status)">
              <!-- 正常流转：下一状态按钮 -->
              <el-popconfirm
                :title="`确定${nextAction(row.status).label}该订单吗？`"
                :confirm-button-text="nextAction(row.status).label"
                cancel-button-text="取消"
                @confirm="handleUpdateStatus(row, nextAction(row.status).status)"
              >
                <template #reference>
                  <el-button link type="primary">
                    {{ nextAction(row.status).label }}
                  </el-button>
                </template>
              </el-popconfirm>
              <!-- 配送开始前允许取消订单：弹窗填写拒单原因告知用户 -->
              <el-button
                v-if="canCancel(row.status)"
                link
                type="danger"
                @click="openCancelDialog(row)"
              >
                取消订单
              </el-button>
            </template>
            <!-- 已完成 / 已取消为终态，无可用操作 -->
            <span v-else class="muted">-</span>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 取消订单弹窗：强制填写拒单原因，原因会保存并展示给用户端订单 -->
    <el-dialog
      v-model="cancelDialogVisible"
      title="取消订单"
      width="460px"
      :close-on-click-modal="false"
      @closed="resetCancelDialog"
    >
      <p class="cancel-dialog-tip">
        订单 #{{ cancelTarget?.order_no || cancelTarget?.id }} 取消后不可恢复，请填写拒单原因告知用户。
      </p>
      <el-input
        v-model="cancelReason"
        type="textarea"
        :rows="4"
        :maxlength="CANCEL_REASON_MAX_LENGTH"
        show-word-limit
        resize="none"
        placeholder="例如：库存不足 / 当前配送繁忙 / 联系电话无法接通"
      />
      <template #footer>
        <el-button @click="cancelDialogVisible = false">再想想</el-button>
        <el-button
          type="danger"
          :loading="cancelSubmitting"
          @click="submitCancel"
        >
          确认取消订单
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { ElMessage } from 'element-plus';
import { listAdminOrders, updateOrderStatus } from '../api/order';

// 订单 6 态定义（与后端 schemas/order.py 的 OrderStatus 保持一致）
const STATUS_OPTIONS = [
  { value: 'PENDING', label: '待处理', tagType: 'warning' },
  { value: 'ACCEPTED', label: '已接单', tagType: 'primary' },
  { value: 'PREPARING', label: '备货中', tagType: 'warning' },
  { value: 'DELIVERING', label: '配送中', tagType: 'primary' },
  { value: 'COMPLETED', label: '已完成', tagType: 'success' },
  { value: 'CANCELLED', label: '已取消', tagType: 'info' },
];

// 每个非终态允许流转到的下一状态及按钮文案（对应后端 ALLOWED_TRANSITIONS）
const NEXT_ACTIONS = {
  PENDING: { status: 'ACCEPTED', label: '接单' },
  ACCEPTED: { status: 'PREPARING', label: '开始备货' },
  PREPARING: { status: 'DELIVERING', label: '开始配送' },
  DELIVERING: { status: 'COMPLETED', label: '完成配送' },
};

// 允许取消的状态：进入配送前（配送中/已完成/已取消不允许取消）
const CANCELLABLE_STATUSES = ['PENDING', 'ACCEPTED', 'PREPARING'];

// 支付状态占位文案（本期不接支付，默认 UNPAID）
const PAY_STATUS_LABELS = {
  UNPAID: '未支付',
  PAID: '已支付',
  REFUNDED: '已退款',
};

// 拒单原因最大长度（与后端 schemas/order.py 的 max_length=200 保持一致）
const CANCEL_REASON_MAX_LENGTH = 200;

// 订单列表
const orders = ref([]);
// 列表加载中
const loading = ref(false);
// 状态筛选：ALL 表示全部，其余为后端状态枚举值
const statusFilter = ref('ALL');

// 取消订单弹窗是否显示
const cancelDialogVisible = ref(false);
// 当前待取消的订单（点击「取消订单」时记录，供弹窗展示订单号）
const cancelTarget = ref(null);
// 弹窗中输入的拒单原因
const cancelReason = ref('');
// 取消提交中（防止重复点击）
const cancelSubmitting = ref(false);

/**
 * 获取状态对应的展示文案与标签类型。
 * @param {string} status 订单状态枚举值
 * @returns {{label: string, tagType: string}} 展示配置，未知状态兜底为 info 标签
 */
function statusMeta(status) {
  return (
    STATUS_OPTIONS.find((item) => item.value === status) ?? {
      label: status || '-',
      tagType: 'info',
    }
  );
}

/**
 * 获取当前状态允许的下一步操作。
 * @param {string} status 当前订单状态
 * @returns {{status: string, label: string} | null} 下一状态与按钮文案，终态返回 null
 */
function nextAction(status) {
  return NEXT_ACTIONS[status] ?? null;
}

/**
 * 判断当前状态是否允许取消订单。
 * @param {string} status 当前订单状态
 * @returns {boolean} 允许取消返回 true
 */
function canCancel(status) {
  return CANCELLABLE_STATUSES.includes(status);
}

/**
 * 支付状态枚举转中文文案。
 * @param {string} status 支付状态
 * @returns {string} 中文文案，未知值原样返回
 */
function payStatusLabel(status) {
  return PAY_STATUS_LABELS[status] ?? status ?? '-';
}

/**
 * 金额格式化为两位小数。
 * @param {number|string} value 金额
 * @returns {string} 如 30.00
 */
function formatMoney(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
}

/**
 * 格式化后端 ISO 时间字符串为「YYYY-MM-DD HH:mm:ss」。
 * @param {string} value 后端返回的时间字符串
 * @returns {string} 展示文本，空值返回 '-'
 */
function formatDateTime(value) {
  if (!value) {
    return '-';
  }
  return String(value).replace('T', ' ').slice(0, 19);
}

/**
 * 拉取管理端订单列表。
 * 请求失败时错误提示已由 request 拦截器处理，这里只需复位 loading。
 */
async function loadOrders() {
  loading.value = true;
  try {
    const status = statusFilter.value === 'ALL' ? '' : statusFilter.value;
    orders.value = await listAdminOrders(status);
  } finally {
    loading.value = false;
  }
}

/**
 * 修改订单状态，成功后提示并刷新列表。
 * @param {object} row 当前订单行数据
 * @param {string} targetStatus 目标状态
 * @param {string} [cancelReason] 取消/拒单原因（仅 targetStatus 为 CANCELLED 时需要）
 * @returns {Promise<boolean>} 成功返回 true，失败返回 false（供取消弹窗决定是否关闭）
 */
async function handleUpdateStatus(row, targetStatus, cancelReason) {
  try {
    await updateOrderStatus(row.id, targetStatus, cancelReason);
    const meta = statusMeta(targetStatus);
    ElMessage.success(`订单 #${row.order_no || row.id} 已更新为「${meta.label}」`);
    await loadOrders();
    return true;
  } catch (error) {
    // 失败提示已由 request 拦截器统一弹出，这里无需重复提示
    return false;
  }
}

/**
 * 打开取消订单弹窗：记录目标订单并清空上次输入的原因。
 * @param {object} row 待取消的订单行数据
 */
function openCancelDialog(row) {
  cancelTarget.value = row;
  cancelReason.value = '';
  cancelDialogVisible.value = true;
}

/**
 * 关闭弹窗后重置状态，避免下次打开残留上一次的目标与输入。
 */
function resetCancelDialog() {
  cancelTarget.value = null;
  cancelReason.value = '';
}

/**
 * 提交取消订单：原因必填（去空格后非空），校验通过后调用状态更新接口，
 * 仅在成功时关闭弹窗；失败时保持弹窗打开，方便管理员修改原因后重试。
 */
async function submitCancel() {
  const reason = cancelReason.value.trim();
  // 必填校验：拒单原因为空则提示并终止，不发起请求
  if (!reason) {
    ElMessage.warning('请填写拒单原因');
    return;
  }
  // 长度兜底校验：与后端 max_length 一致，避免后端 422 才报错
  if (reason.length > CANCEL_REASON_MAX_LENGTH) {
    ElMessage.warning(`拒单原因不能超过 ${CANCEL_REASON_MAX_LENGTH} 个字`);
    return;
  }
  const target = cancelTarget.value;
  if (!target) {
    return;
  }
  cancelSubmitting.value = true;
  try {
    const success = await handleUpdateStatus(target, 'CANCELLED', reason);
    if (success) {
      cancelDialogVisible.value = false;
    }
  } finally {
    cancelSubmitting.value = false;
  }
}

// 页面首次进入时加载全部订单
loadOrders();
</script>

<style scoped>
.order-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.toolbar-right {
  display: flex;
  gap: 8px;
}

.table-card {
  border-radius: 10px;
}

.order-item-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  line-height: 1.7;
}

.item-name {
  color: #303133;
}

.item-price {
  color: #86909c;
  font-size: 12px;
  white-space: nowrap;
}

.total-amount {
  font-weight: 600;
  color: #00b578;
}

/* 收货信息：收货人一行，地址一行，地址允许折行展示 */
.shipping-receiver {
  color: #303133;
  line-height: 1.6;
}

.shipping-phone {
  margin-left: 6px;
  color: #86909c;
  font-size: 12px;
}

.shipping-address {
  color: #606266;
  font-size: 12px;
  line-height: 1.5;
  white-space: normal;
  word-break: break-all;
}

.muted {
  color: #86909c;
}

/* 拒单原因：用醒目红色提示管理员该订单被拒及原因 */
.cancel-reason {
  color: #f53f3f;
}

/* 取消弹窗内的说明文案 */
.cancel-dialog-tip {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.6;
  color: #606266;
}
</style>

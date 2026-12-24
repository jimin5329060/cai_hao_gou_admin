<!--
  菜品管理页
  功能：列表展示全部菜品（含已下架）、上架新菜品、编辑、下架、上传菜品图片。
  数据全部来自现有 FastAPI 管理端接口，本页只负责界面交互与状态管理。
-->
<template>
  <div class="dish-page">
    <!-- 顶部操作栏 -->
    <div class="toolbar">
      <div class="toolbar-left">
        <el-radio-group v-model="statusFilter" @change="loadDishes">
          <el-radio-button label="all">全部</el-radio-button>
          <el-radio-button label="active">已上架</el-radio-button>
          <el-radio-button label="inactive">已下架</el-radio-button>
        </el-radio-group>
      </div>
      <div class="toolbar-right">
        <el-button :loading="loading" @click="loadDishes">刷新</el-button>
        <el-button type="primary" @click="openCreateDialog">上架菜品</el-button>
      </div>
    </div>

    <!-- 菜品表格 -->
    <el-card shadow="never" class="table-card">
      <el-table
        v-loading="loading"
        :data="filteredDishes"
        stripe
        empty-text="暂无菜品，点击右上角「上架菜品」开始"
        style="width: 100%"
      >
        <el-table-column label="图片" width="96">
          <template #default="{ row }">
            <el-image
              v-if="row.image"
              :src="resolveAssetUrl(row.image)"
              :preview-src-list="[resolveAssetUrl(row.image)]"
              fit="cover"
              preview-teleported
              class="dish-thumb"
            >
              <!-- 图片加载失败兜底 -->
              <template #error>
                <div class="thumb-placeholder">
                  <el-icon><Picture /></el-icon>
                </div>
              </template>
            </el-image>
            <div v-else class="thumb-placeholder">
              <el-icon><Picture /></el-icon>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="name" label="名称" min-width="140" />
        <el-table-column prop="category" label="分类" width="110">
          <template #default="{ row }">{{ row.category || '-' }}</template>
        </el-table-column>
        <el-table-column label="价格" width="150">
          <template #default="{ row }">
            <div class="price-cell">¥{{ Number(row.price).toFixed(2) }}/{{ row.unit || '份' }}</div>
            <div v-if="specText(row)" class="spec-cell">{{ specText(row) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="库存" width="110">
          <template #default="{ row }">
            {{
              row.stock === null || row.stock === undefined
                ? '不限'
                : `${row.stock} ${row.unit || '份'}`
            }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.is_active ? 'success' : 'info'" size="small">
              {{ row.is_active ? '已上架' : '已下架' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="description" label="描述" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">{{ row.description || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEditDialog(row)">编辑</el-button>
            <el-popconfirm
              v-if="row.is_active"
              title="确定下架该菜品吗？下架后 App 端不再展示。"
              confirm-button-text="下架"
              cancel-button-text="取消"
              @confirm="handleRemove(row)"
            >
              <template #reference>
                <el-button link type="danger">下架</el-button>
              </template>
            </el-popconfirm>
            <!-- 已下架的菜品可重新上架 -->
            <el-popconfirm
              v-else
              title="确定重新上架该菜品吗？上架后 App 端将重新展示。"
              confirm-button-text="重新上架"
              cancel-button-text="取消"
              @confirm="handleRestore(row)"
            >
              <template #reference>
                <el-button link type="success">重新上架</el-button>
              </template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 上架 / 编辑弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑菜品' : '上架菜品'"
      width="520px"
      :close-on-click-modal="false"
      @closed="resetForm"
    >
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="76px">
        <el-form-item label="名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入菜品名称" maxlength="100" />
        </el-form-item>

        <el-form-item label="图片">
          <div class="image-uploader">
            <el-image
              v-if="form.image"
              :src="resolveAssetUrl(form.image)"
              fit="cover"
              class="upload-preview"
            />
            <div class="upload-actions">
              <el-upload
                :show-file-list="false"
                accept="image/*"
                :http-request="handleUploadImage"
              >
                <el-button :loading="uploading">
                  {{ uploading ? '上传中...' : form.image ? '更换图片' : '上传图片' }}
                </el-button>
              </el-upload>
              <el-button v-if="form.image" link type="danger" @click="form.image = null">
                移除图片
              </el-button>
            </div>
          </div>
        </el-form-item>

        <el-form-item label="价格" prop="price">
          <div class="price-editor">
            <!-- 单位放在价格输入框左侧：管理端先选售卖单位，再填每单位价格 -->
            <div class="price-row">
              <el-select
                v-model="form.unit"
                class="unit-select"
                placeholder="单位"
                filterable
                allow-create
                default-first-option
                @change="handleUnitChange"
              >
                <el-option v-for="unit in unitOptions" :key="unit" :label="unit" :value="unit" />
              </el-select>
              <el-input-number
                v-model="form.price"
                :min="0.01"
                :precision="2"
                :step="1"
                controls-position="right"
              />
              <span class="unit">元/{{ form.unit || '份' }}</span>
            </div>
            <!-- 净含量：告诉用户每单位大约多少克；单位为「斤」时固定 500 克不可修改 -->
            <div class="price-row">
              <span class="weight-label">净含量</span>
              <el-input-number
                v-model="form.weight_g"
                class="weight-input"
                :min="1"
                :max="99999"
                :step="50"
                :precision="0"
                :value-on-clear="null"
                :disabled="form.unit === '斤'"
                controls-position="right"
                placeholder="选填"
              />
              <span class="unit">克/{{ form.unit || '份' }}</span>
            </div>
            <!-- 用户端展示预览：提交前让管理员确认「多少钱、多少克」的最终文案 -->
            <div class="price-preview">{{ pricePreview }}</div>
          </div>
        </el-form-item>

        <el-form-item label="分类" prop="category">
          <el-input v-model="form.category" placeholder="如：蔬菜 / 水果 / 肉类" maxlength="50" />
        </el-form-item>

        <el-form-item label="库存" prop="stock">
          <el-input-number
            v-model="form.stock"
            :min="0"
            :step="1"
            :value-on-clear="null"
            controls-position="right"
            placeholder="留空表示不限库存"
          />
          <span class="unit">{{ form.unit || '份' }}（留空不限）</span>
        </el-form-item>

        <el-form-item label="描述" prop="description">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="3"
            placeholder="菜品描述（可选）"
          />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">
          {{ editingId ? '保存修改' : '确认上架' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { Picture } from '@element-plus/icons-vue';
import {
  listAdminDishes,
  createDish,
  updateDish,
  removeDish,
  updateDishStatus,
  uploadDishImage,
} from '../api/dish';
import { resolveAssetUrl } from '../utils/assetUrl';

// ---------------- 列表状态 ----------------
// 全部菜品（后端返回含已下架）
const dishes = ref([]);
// 列表加载中
const loading = ref(false);
// 状态筛选：all 全部 / active 已上架 / inactive 已下架
const statusFilter = ref('all');

// 根据状态筛选计算要展示的菜品
const filteredDishes = computed(() => {
  if (statusFilter.value === 'active') {
    return dishes.value.filter((item) => item.is_active);
  }
  if (statusFilter.value === 'inactive') {
    return dishes.value.filter((item) => !item.is_active);
  }
  return dishes.value;
});

/**
 * 拉取管理端菜品列表。
 * 请求失败时错误提示已由 request 拦截器处理，这里只需复位 loading。
 */
async function loadDishes() {
  loading.value = true;
  try {
    dishes.value = await listAdminDishes();
  } finally {
    loading.value = false;
  }
}

// ---------------- 弹窗表单状态 ----------------
// 弹窗显隐
const dialogVisible = ref(false);
// 编辑中的菜品 id；null 表示新增（上架）
const editingId = ref(null);
// 保存中（防重复提交）
const saving = ref(false);
// 图片上传中
const uploading = ref(false);
// 表单引用（用于校验）
const formRef = ref(null);

// 常用售卖单位（下拉可直接选择，也支持输入自定义单位）
const unitOptions = ['份', '斤', '盒', '袋', '把', '个', '瓶', '箱'];

// 「斤」固定换算：1 斤 = 500 克（与后端 CRUD、App 端展示规则一致）
const JIN_UNIT = '斤';
const JIN_WEIGHT_G = 500;

// 表单数据（与后端 DishCreate/DishUpdate 字段一致）
const form = reactive({
  name: '',
  image: null,
  price: 1,
  // 售卖单位：显示在价格输入框左侧
  unit: '份',
  // 每单位净含量（克），null 表示未填写（按斤售卖时固定 500）
  weight_g: null,
  category: '',
  description: '',
  stock: null,
});

/**
 * 生成克重展示文案，管理端预览/表格与 App 端展示规则保持一致。
 * @param {object} dish 含 unit 与 weight_g 的菜品对象
 * @returns {string} 如「500g/斤」「约300g/份」；未填写克重时返回空串
 */
function specText(dish) {
  const unit = (dish.unit || '份').trim() || '份';
  // 斤固定 500 克：即使历史数据 weight_g 为空也展示 500g/斤
  if (unit === JIN_UNIT) {
    return '500g/斤';
  }
  const weight = Number(dish.weight_g);
  if (!dish.weight_g || !Number.isFinite(weight) || weight <= 0) {
    return '';
  }
  return `约${weight}g/${unit}`;
}

// 用户端展示预览：如「用户端展示：¥18.00/斤 · 500g/斤」
const pricePreview = computed(() => {
  const unit = (form.unit || '份').trim() || '份';
  const price = Number(form.price);
  const amount = Number.isFinite(price) ? price.toFixed(2) : '0.00';
  const spec = specText({
    unit,
    weight_g: unit === JIN_UNIT ? JIN_WEIGHT_G : form.weight_g,
  });
  return `用户端展示：¥${amount}/${unit}${spec ? ` · ${spec}` : ''}`;
});

/**
 * 单位切换时联动净含量。
 * - 切到「斤」：自动写入 500 克（输入框禁用，保证 1 斤 = 500 克）
 * - 从「斤」切到其他单位：清除自动带入的 500 克，避免误当每份 500g
 * @param {string} unit 新选中的售卖单位
 */
function handleUnitChange(unit) {
  const cleaned = (unit || '').trim();
  if (cleaned === JIN_UNIT) {
    form.unit = JIN_UNIT;
    form.weight_g = JIN_WEIGHT_G;
  } else if (form.weight_g === JIN_WEIGHT_G) {
    form.unit = cleaned;
    form.weight_g = null;
  }
}

// 表单校验规则：名称必填、价格必填且大于 0
const formRules = {
  name: [{ required: true, message: '请输入菜品名称', trigger: 'blur' }],
  price: [{ required: true, message: '请输入价格', trigger: 'blur' }],
};

/**
 * 打开「上架菜品」弹窗，表单恢复初始值。
 */
function openCreateDialog() {
  editingId.value = null;
  dialogVisible.value = true;
}

/**
 * 打开「编辑菜品」弹窗，把当前行数据回填到表单。
 * @param {object} row 表格行菜品数据
 */
function openEditDialog(row) {
  editingId.value = row.id;
  form.name = row.name ?? '';
  form.image = row.image ?? null;
  form.price = Number(row.price ?? 0);
  // 历史菜品没有 unit 字段时按「份」兜底；单位为斤时克重固定 500
  form.unit = row.unit || '份';
  form.weight_g = form.unit === JIN_UNIT ? JIN_WEIGHT_G : row.weight_g ?? null;
  form.category = row.category ?? '';
  form.description = row.description ?? '';
  form.stock = row.stock ?? null;
  dialogVisible.value = true;
}

/**
 * 弹窗完全关闭后重置表单，避免下次打开残留上次内容。
 */
function resetForm() {
  editingId.value = null;
  form.name = '';
  form.image = null;
  form.price = 1;
  form.unit = '份';
  form.weight_g = null;
  form.category = '';
  form.description = '';
  form.stock = null;
  formRef.value?.clearValidate();
}

/**
 * 自定义图片上传：调用后端 /admin/dishes/upload，把返回的 URL 回填到表单。
 * @param {object} options el-upload 提供的参数，含 file 文件对象
 */
async function handleUploadImage(options) {
  uploading.value = true;
  try {
    const res = await uploadDishImage(options.file);
    form.image = res.url;
    ElMessage.success('图片上传成功');
    options.onSuccess?.(res);
  } catch (error) {
    // 错误提示已由拦截器弹出，这里只需通知上传组件失败
    options.onError?.(error);
  } finally {
    uploading.value = false;
  }
}

/**
 * 提交表单：根据 editingId 决定上架或编辑，成功后关闭弹窗并刷新列表。
 */
async function handleSubmit() {
  if (!formRef.value) {
    return;
  }
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid || saving.value) {
    return;
  }

  // 单位校验：下拉未清空时一般不会为空，这里兜底防止自定义输入空白或超长
  const unit = (form.unit || '').trim();
  if (!unit) {
    ElMessage.warning('请选择或输入售卖单位');
    return;
  }
  if (unit.length > 10) {
    ElMessage.warning('售卖单位最多 10 个字');
    return;
  }
  saving.value = true;

  // 按斤售卖固定提交 500 克；其他单位留空转 null（表示不展示克重）
  let weightG = null;
  if (unit === JIN_UNIT) {
    weightG = JIN_WEIGHT_G;
  } else if (form.weight_g !== null && form.weight_g !== undefined) {
    weightG = Number(form.weight_g);
  }

  // 组装请求体：空分类/描述转 null，避免提交空字符串覆盖
  const payload = {
    name: form.name.trim(),
    image: form.image || null,
    price: Number(form.price),
    unit,
    weight_g: weightG,
    category: form.category?.trim() ? form.category.trim() : null,
    description: form.description?.trim() ? form.description.trim() : null,
    stock: form.stock === null || form.stock === undefined ? null : Number(form.stock),
  };

  try {
    if (editingId.value) {
      await updateDish(editingId.value, payload);
      ElMessage.success('保存成功');
    } else {
      await createDish(payload);
      ElMessage.success('上架成功');
    }
    dialogVisible.value = false;
    await loadDishes();
  } finally {
    saving.value = false;
  }
}

/**
 * 下架菜品（逻辑下架），成功后刷新列表。
 * @param {object} row 表格行菜品数据
 */
async function handleRemove(row) {
  await removeDish(row.id);
  ElMessage.success('已下架');
  await loadDishes();
}

/**
 * 重新上架菜品（将 is_active 置回 true），成功后刷新列表。
 * @param {object} row 表格行菜品数据
 */
async function handleRestore(row) {
  await updateDishStatus(row.id, true);
  ElMessage.success('已重新上架');
  await loadDishes();
}

// 页面首次进入时加载菜品列表
loadDishes();
</script>

<style scoped>
.dish-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.toolbar-right {
  display: flex;
  gap: 8px;
}

.table-card {
  border-radius: 10px;
}

.dish-thumb {
  width: 60px;
  height: 60px;
  border-radius: 8px;
  display: block;
}

.thumb-placeholder {
  width: 60px;
  height: 60px;
  border-radius: 8px;
  background-color: #f2f3f5;
  color: #86909c;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
}

.image-uploader {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.upload-preview {
  width: 88px;
  height: 88px;
  border-radius: 8px;
  border: 1px solid #ebeef5;
  display: block;
}

.upload-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.unit {
  margin-left: 10px;
  font-size: 13px;
  color: #86909c;
}

/* 价格编辑区：单位 + 单价一行，净含量一行，下方为用户端展示预览 */
.price-editor {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
}

.price-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.price-row .unit {
  margin-left: 0;
}

.unit-select {
  width: 92px;
}

.weight-label {
  font-size: 13px;
  color: #606266;
}

.weight-input {
  width: 140px;
}

.price-preview {
  font-size: 12px;
  color: #86909c;
  line-height: 1.5;
}

/* 表格价格列：主行展示「¥单价/单位」，副行展示克重 */
.price-cell {
  font-weight: 600;
  color: #303133;
  line-height: 1.4;
}

.spec-cell {
  margin-top: 2px;
  font-size: 12px;
  color: #86909c;
  line-height: 1.4;
}
</style>

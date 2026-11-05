import { useEffect } from "react";
import { Message, Modal } from "@arco-design/web-react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../stores/auth";

export default function RegistrationReminder() {
  const user = useAuthStore((s) => s.user);
  const reminder = useAuthStore((s) => s.registrationReminder);
  const dismiss = useAuthStore((s) => s.dismissRegistrationReminder);
  const navigate = useNavigate();

  useEffect(() => {
    if (reminder && "error" in reminder) {
      Message.warning("待审核申请查询失败，请稍后到后台查看");
      dismiss();
    }
  }, [reminder, dismiss]);

  const total = reminder && "total" in reminder ? reminder.total : 0;
  return (
    <Modal
      title={`有 ${total} 个注册申请等待审核`}
      visible={user?.role === "ADMIN" && total > 0}
      okText="前往审核"
      cancelText="稍后处理"
      maskClosable={false}
      onCancel={dismiss}
      onOk={() => {
        dismiss();
        navigate("/admin?tab=users&userTab=pending");
      }}
      style={{ width: 440, maxWidth: "calc(100vw - 32px)" }}
    >
      用户需经管理员或教师审批后才能使用，请及时处理。
    </Modal>
  );
}

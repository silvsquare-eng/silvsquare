import { useState, useEffect, useRef } from 'react';
import { X, CheckCircle } from 'lucide-react';
import { useModal } from '@/hooks/useModal';
import { SITE_CONFIG, getRepNumber } from '@/config/site';
import gsap from 'gsap';

interface FormData {
  restaurantName: string;
  city: string;
  branches: string;
  activityType: string;
  menuLink: string;
  phone: string;
}

export function ContactModal({ lang = 'ar' }: { lang?: 'ar' | 'en' }) {
  const { isOpen, closeModal } = useModal();
  const overlayRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, boolean>>>({});
  const [formData, setFormData] = useState<FormData>({
    restaurantName: '',
    city: '',
    branches: '1',
    activityType: '',
    menuLink: '',
    phone: '',
  });

  useEffect(() => {
    if (!isOpen) return;

    const overlay = overlayRef.current;
    const modal = modalRef.current;
    if (!overlay || !modal) return;

    gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out' });
    gsap.fromTo(
      modal,
      { opacity: 0, y: 30 },
      { opacity: 1, y: 0, duration: 0.4, ease: 'cubic-bezier(0.16, 1, 0.3, 1)', delay: 0.1 }
    );
  }, [isOpen]);

  const handleClose = () => {
    const finishClose = () => {
      setSubmitted(false);
      setErrors({});
      closeModal();
    };

    const overlay = overlayRef.current;
    const modal = modalRef.current;
    if (!overlay || !modal) {
      finishClose();
      return;
    }

    gsap.to(modal, { opacity: 0, y: 30, duration: 0.3, ease: 'power2.in' });
    gsap.to(overlay, {
      opacity: 0,
      duration: 0.3,
      delay: 0.1,
      onComplete: finishClose,
    });
  };

  const validate = () => {
    const newErrors: Partial<Record<keyof FormData, boolean>> = {};
    if (!formData.restaurantName.trim()) newErrors.restaurantName = true;
    if (!formData.city.trim()) newErrors.city = true;
    if (!formData.activityType) newErrors.activityType = true;
    if (!formData.phone.trim()) newErrors.phone = true;
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const phoneNumber = getRepNumber();
    const activityLabels: Record<string, string> = lang === 'en'
      ? { cafe: 'Cafe', fastfood: 'Fast Food', home: 'Home Business', family: 'Family Restaurant', other: 'Other' }
      : { cafe: 'كافيه', fastfood: 'مطعم وجبات سريعة', home: 'مشروع منزلي', family: 'مطعم عائلي', other: 'أخرى' };

    const msgLines = lang === 'en'
      ? [
          'Hello, I would like to request a packaging quote:',
          `• Business Name: ${formData.restaurantName}`,
          `• City: ${formData.city}`,
          `• Branches: ${formData.branches}`,
          `• Activity Type: ${activityLabels[formData.activityType] || formData.activityType}`,
          formData.menuLink ? `• Menu Link: ${formData.menuLink}` : '',
          `• Phone: ${formData.phone}`,
        ]
      : [
          'السلام عليكم، أرغب في طلب تسعيرة تغليف:',
          `• اسم المطعم/المشروع: ${formData.restaurantName}`,
          `• المدينة: ${formData.city}`,
          `• عدد الفروع: ${formData.branches}`,
          `• نوع النشاط: ${activityLabels[formData.activityType] || formData.activityType}`,
          formData.menuLink ? `• رابط المنيو: ${formData.menuLink}` : '',
          `• رقم الجوال: ${formData.phone}`,
        ];

    const whatsappUrl = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(msgLines.filter(Boolean).join('\n'))}`;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');

    setSubmitted(true);

    setTimeout(() => {
      handleClose();
    }, 3000);
  };

  const inputClass = (field: keyof FormData) =>
    `w-full bg-sand border rounded-input px-4 py-3 text-body transition-all duration-300 focus:outline-none focus:border-primary-accent focus:ring-2 focus:ring-primary-accent/10 ${
      errors[field] ? 'border-red-400' : 'border-primary-dark/[0.08]'
    } ${lang === 'en' ? 'text-left' : 'text-right'}`;

  if (!isOpen) return null;

  const t = {
    title: lang === 'en' ? (SITE_CONFIG.ui_en?.request_quote_button || 'Request Packaging Quote') : (SITE_CONFIG.ui?.request_quote_button || 'اطلب تسعيرة تغليف مطعمك'),
    subtitle: lang === 'en' ? 'We reply within 24 hours' : 'نرد عليك خلال 24 ساعة',
    restaurantName: lang === 'en' ? 'Restaurant/Business Name *' : 'اسم المطعم أو المشروع *',
    restaurantNamePlaceholder: lang === 'en' ? 'e.g., Nora Cafe' : 'مثال: كافيه نورة',
    city: lang === 'en' ? 'City *' : 'المدينة *',
    cityPlaceholder: lang === 'en' ? 'e.g., Riyadh' : 'مثال: الرياض',
    branches: lang === 'en' ? 'Number of Branches' : 'عدد الفروع',
    branchesOptions: lang === 'en' 
      ? [{val: '1', label: '1 Branch'}, {val: '2', label: '2 Branches'}, {val: '3-5', label: '3-5 Branches'}, {val: '6+', label: '6+ Branches'}]
      : [{val: '1', label: '1 فرع'}, {val: '2', label: '2 فروع'}, {val: '3-5', label: '3–5 فروع'}, {val: '6+', label: '6+ فروع'}],
    activityType: lang === 'en' ? 'Activity Type *' : 'نوع النشاط *',
    activityOptions: lang === 'en'
      ? [{val: '', label: 'Select...'}, {val: 'cafe', label: 'Cafe'}, {val: 'fastfood', label: 'Fast Food'}, {val: 'home', label: 'Home Business'}, {val: 'family', label: 'Family Restaurant'}, {val: 'other', label: 'Other'}]
      : [{val: '', label: 'اختر...'}, {val: 'cafe', label: 'كافيه'}, {val: 'fastfood', label: 'مطعم وجبات سريعة'}, {val: 'home', label: 'مشروع منزلي'}, {val: 'family', label: 'مطعم عائلي'}, {val: 'other', label: 'أخرى'}],
    menuLink: lang === 'en' ? 'Menu Link (if any)' : 'رابط المنيو (إن وجد)',
    phone: lang === 'en' ? 'Phone / WhatsApp *' : 'رقم الجوال / واتساب *',
    submit: lang === 'en' ? 'Submit Request' : 'إرسال الطلب',
    privacy: lang === 'en' ? 'Your data is protected and will not be shared with any third party.' : 'بياناتك محمية ولن نشاركها مع أي طرف ثالث.',
    successTitle: lang === 'en' ? 'Request sent successfully!' : 'تم إرسال طلبك بنجاح!',
    successSub: lang === 'en' ? 'We will contact you within 24 hours' : 'سنتواصل معك خلال 24 ساعة',
  };

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[2000] flex items-center justify-center p-5"
      style={{ backgroundColor: 'rgba(24,20,17,0.6)', backdropFilter: 'blur(4px)' }}
      onClick={(e) => {
        if (e.target === overlayRef.current) handleClose();
      }}
    >
      <div
        ref={modalRef}
        className="bg-white rounded-2xl w-full max-w-[560px] max-h-[90vh] overflow-y-auto p-8 md:p-10 relative"
        dir={lang === 'en' ? 'ltr' : 'rtl'}
      >
        {/* Close button */}
        <button
          onClick={handleClose}
          className={`absolute top-4 ${lang === 'en' ? 'right-4' : 'left-4'} p-2 text-warm-dark hover:text-primary-dark transition-colors`}
          aria-label={lang === 'en' ? 'Close' : 'إغلاق'}
        >
          <X className="w-6 h-6" />
        </button>

        {!submitted ? (
          <>
            <h2 className="text-h2 text-primary-dark mb-2">{t.title}</h2>
            <p className="text-body text-muted-text mb-8">{t.subtitle}</p>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-caption font-semibold text-warm-dark mb-1.5">
                  {t.restaurantName}
                </label>
                <input
                  type="text"
                  placeholder={t.restaurantNamePlaceholder}
                  value={formData.restaurantName}
                  onChange={(e) => setFormData({ ...formData, restaurantName: e.target.value })}
                  className={inputClass('restaurantName')}
                />
              </div>

              <div>
                <label className="block text-caption font-semibold text-warm-dark mb-1.5">
                  {t.city}
                </label>
                <input
                  type="text"
                  placeholder={t.cityPlaceholder}
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  className={inputClass('city')}
                />
              </div>

              <div>
                <label className="block text-caption font-semibold text-warm-dark mb-1.5">
                  {t.branches}
                </label>
                <select
                  value={formData.branches}
                  onChange={(e) => setFormData({ ...formData, branches: e.target.value })}
                  className={inputClass('branches')}
                >
                  {t.branchesOptions.map(opt => (
                    <option key={opt.val} value={opt.val}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-caption font-semibold text-warm-dark mb-1.5">
                  {t.activityType}
                </label>
                <select
                  value={formData.activityType}
                  onChange={(e) => setFormData({ ...formData, activityType: e.target.value })}
                  className={inputClass('activityType')}
                >
                  {t.activityOptions.map(opt => (
                    <option key={opt.val} value={opt.val}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-caption font-semibold text-warm-dark mb-1.5">
                  {t.menuLink}
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={formData.menuLink}
                  onChange={(e) => setFormData({ ...formData, menuLink: e.target.value })}
                  className={inputClass('menuLink')}
                />
              </div>

              <div>
                <label className="block text-caption font-semibold text-warm-dark mb-1.5">
                  {t.phone}
                </label>
                <input
                  type="tel"
                  placeholder={lang === 'en' ? '05XXXXXXXX' : '05XXXXXXXX'}
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className={inputClass('phone')}
                />
              </div>

              <button type="submit" className="btn-primary w-full mt-3">
                {t.submit}
              </button>

              <p className="text-caption text-muted-text text-center mt-4">
                {t.privacy}
              </p>
            </form>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <CheckCircle className="w-12 h-12 text-success-green mb-4" />
            <h3 className="text-h3 text-primary-dark mb-2">{t.successTitle}</h3>
            <p className="text-body text-muted-text">{t.successSub}</p>
          </div>
        )}
      </div>
    </div>
  );
}

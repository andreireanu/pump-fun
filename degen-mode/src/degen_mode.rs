#![no_std]

#[allow(unused_imports)]
use multiversx_sc::imports::*;

pub mod events;
pub mod proxy;
pub mod storage;
use crate::storage::{
    BuyResult, LpState, BURN_ADDRESS, CALLBACK_GAS, DECIMALS_MULTIPLIER, FIRST_BUY_MAX_PERCENTAGE,
    GAS_PER_PAYMENT, ISSUE_TOKEN_COST, KEEP_EXTRA_GAS, LOCK_TOKENS_DURATION, MAX_PERCENTAGE,
    TOKEN_SUPPLY,
};

#[multiversx_sc::contract]
pub trait DegenMode: storage::StorageModule + events::EventsModule + proxy::ProxyModule {
    #[payable("EGLD")]
    #[init]
    fn init(
        &self,
        x0_constant: BigUint,
        y0_constant: BigUint,
        token_name: &ManagedBuffer,
        token_ticker: &ManagedBuffer,
        lp_token_display_name: ManagedBuffer,
        lp_token_ticker: ManagedBuffer,
        owner: ManagedAddress,
        fee_percentage: BigUint,
        dex_threshold: BigUint,
        wegld_token_id: TokenIdentifier,
        xexchange_router_address: ManagedAddress,
        xexchange_simple_lock_address: ManagedAddress,
        wrap_contract_address: ManagedAddress,
    ) {
        let decimals_multipier = BigUint::from(DECIMALS_MULTIPLIER);
        self.x0_constant()
            .set(x0_constant.clone() * &decimals_multipier);
        self.y0_constant()
            .set(y0_constant.clone() * &decimals_multipier);
        self.k_constant()
            .set(x0_constant * y0_constant * &decimals_multipier * &decimals_multipier);
        self.token_name().set(token_name);
        self.token_ticker().set(token_ticker);
        self.lp_token_display_name().set(lp_token_display_name);
        self.lp_token_ticker().set(lp_token_ticker);
        self.owner().set(owner);
        self.first_buy_max_percentage()
            .set(BigUint::from(FIRST_BUY_MAX_PERCENTAGE));
        self.fees_percentage().set(fee_percentage);
        self.dex_threshold()
            .set(dex_threshold * &decimals_multipier);
        self.dex_threshold_reached().set(false);
        self.wegld_token_id().set(wegld_token_id);
        self.xexchange_router_address()
            .set(xexchange_router_address);
        self.xexchange_simple_lock_address()
            .set(xexchange_simple_lock_address);
        self.wrap_contract_address().set(wrap_contract_address);
    }

    #[upgrade]
    fn upgrade(&self) {}

    #[payable("EGLD")]
    #[endpoint(issueToken)]
    fn issue_token(&self, amount_min_optional: OptionalValue<BigUint>) {
        require!(
            !self.issue_token_cooldown().get(),
            "Issue token cooldown is active"
        );
        self.issue_token_cooldown().set(true);

        require!(self.token_id().is_empty(), "Token already issued");
        require!(
            self.owner().get() == self.blockchain().get_caller(),
            "Only owner can issue token"
        );

        let egld_value = self.call_value().egld_value().clone_value();

        if let Some(amount_min) = amount_min_optional.clone().into_option() {
            require!(
                self.buy_on_issue_valid(&amount_min, &egld_value),
                "Invalid buy on issue"
            );
        }

        let mut extra_gas_for_callback = CALLBACK_GAS;
        let egld_value_option = if egld_value == 0 {
            None
        } else {
            extra_gas_for_callback += GAS_PER_PAYMENT;
            Some(egld_value.clone())
        };

        let gas_left = self.blockchain().get_gas_left();
        require!(
            gas_left > extra_gas_for_callback + KEEP_EXTRA_GAS,
            "Insufficient gas for execution"
        );
        let gas_limit = gas_left - extra_gas_for_callback - KEEP_EXTRA_GAS;

        let supply = BigUint::from(TOKEN_SUPPLY) * BigUint::from(DECIMALS_MULTIPLIER);
        self.send()
            .esdt_system_sc_proxy()
            .issue_fungible(
                BigUint::from(ISSUE_TOKEN_COST),
                &self.token_name().get(),
                &self.token_ticker().get(),
                &supply,
                FungibleTokenProperties {
                    num_decimals: 18,
                    can_freeze: false,
                    can_wipe: false,
                    can_pause: false,
                    can_mint: false,
                    can_burn: true,
                    can_change_owner: false,
                    can_upgrade: false,
                    can_add_special_roles: false,
                },
            )
            .with_gas_limit(gas_limit)
            .callback(self.callbacks().token_issue_callback(
                &self.blockchain().get_caller(),
                amount_min_optional.into_option(),
                egld_value_option,
            ))
            .with_extra_gas_for_callback(extra_gas_for_callback)
            .register_promise();
    }

    #[promises_callback]
    fn token_issue_callback(
        &self,
        caller: &ManagedAddress,
        amount_min_option: Option<BigUint>,
        egld_value_option: Option<BigUint>,
        #[call_result] result: ManagedAsyncCallResult<()>,
    ) {
        self.issue_token_cooldown().set(false);

        match result {
            ManagedAsyncCallResult::Ok(()) => {
                let (token_id, _) = self.call_value().egld_or_single_fungible_esdt();
                let token_id = token_id.unwrap_esdt();
                self.token_id().set(token_id.clone());
                self.sold_amount().set(BigUint::from(0u64));
                self.degen_token_create_event(&token_id);
                if let (Some(amount_min), Some(egld_value)) = (amount_min_option, egld_value_option)
                {
                    let buy_result =
                        self.buy_token_internal(&amount_min, egld_value.clone(), caller);
                    if let BuyResult::Fail = buy_result {
                        self.send().direct_egld(caller, &egld_value);
                    }
                };
            }
            ManagedAsyncCallResult::Err(_) => {
                if let Some(egld_value) = egld_value_option {
                    self.send().direct_egld(caller, &egld_value);
                };
            }
        }
    }

    #[payable("*")]
    #[endpoint(buyToken)]
    fn buy_token(&self, amount_min: BigUint) {
        require!(!self.token_id().is_empty(), "Token not issued");
        require!(!self.dex_threshold_reached().get(), "Buy limit reached");
        let caller = self.blockchain().get_caller();
        let egld_value = self.call_value().egld_value().clone_value();
        let buy_result = self.buy_token_internal(&amount_min, egld_value, &caller);
        if let BuyResult::Fail = buy_result {
            sc_panic!("Slippage exceeded");
        }
    }

    fn buy_on_issue_valid(&self, amount_min: &BigUint, egld_value: &BigUint) -> bool {
        let fee_percentage = &self.fees_percentage().get();
        let fee = egld_value * fee_percentage / BigUint::from(MAX_PERCENTAGE);
        let egld_value_swap = egld_value - &fee;
        let token_swap_amount = self.calculate_buy_amount(&egld_value_swap);
        token_swap_amount >= *amount_min
    }

    fn buy_token_internal(
        &self,
        amount_min: &BigUint,
        mut egld_value: BigUint,
        caller: &ManagedAddress,
    ) -> BuyResult {
        let sold_amount = self.sold_amount().get();
        let dex_threshold = self.dex_threshold().get();

        let fee_percentage = &self.fees_percentage().get();
        let mut fee = &egld_value * fee_percentage / BigUint::from(MAX_PERCENTAGE);
        let mut egld_value_swap = &egld_value - &fee;
        let mut token_swap_amount = self.calculate_buy_amount(&egld_value_swap);

        if &sold_amount + &token_swap_amount >= dex_threshold {
            egld_value_swap = self.calculate_last_buy(&dex_threshold, &egld_value);
            let new_egld_value = &egld_value_swap * &BigUint::from(MAX_PERCENTAGE)
                / (BigUint::from(MAX_PERCENTAGE) - fee_percentage);
            let left_egld_value = egld_value - &new_egld_value;
            egld_value = new_egld_value;

            fee = &egld_value * fee_percentage / BigUint::from(MAX_PERCENTAGE);
            egld_value_swap = &egld_value - &fee;
            token_swap_amount = self.calculate_buy_amount(&egld_value_swap);

            self.send().direct_egld(caller, &left_egld_value);
            self.dex_threshold_reached().set(true);
            self.threshold_reached_event(self.token_id().get());
        } else if token_swap_amount < *amount_min {
            return BuyResult::Fail;
        }

        self.send()
            .direct_esdt(caller, &self.token_id().get(), 0, &token_swap_amount);
        self.sold_amount()
            .update(|current| *current += &token_swap_amount);
        self.egld_amount()
            .update(|current| *current += &egld_value_swap);
        self.fees().update(|current| *current += &fee);

        self.buy_token_event(
            caller,
            &egld_value,
            &token_swap_amount,
            &self.token_id().get(),
            events::TokenEvent {
                egld_amount: self.egld_amount().get(),
                sold_amount: self.sold_amount().get(),
                timestamp: self.blockchain().get_block_timestamp(),
                fee,
                amount_min: amount_min.clone(),
            },
        );

        BuyResult::Success
    }

    #[payable("*")]
    #[endpoint(sellToken)]
    fn sell_token(&self, egld_min: &BigUint) {
        require!(!self.dex_threshold_reached().get(), "Buy limit reached");
        let payment = self.call_value().single_esdt();
        require!(
            payment.token_identifier == self.token_id().get(),
            "Incorrect token sent or token not issued"
        );
        let egld_swap_amount = self.calculate_sell_amount(&payment.amount);
        let fee = &egld_swap_amount * &self.fees_percentage().get() / BigUint::from(MAX_PERCENTAGE);
        let egld_value = egld_swap_amount.clone() - &fee;
        if egld_value < *egld_min {
            sc_panic!("Slippage exceeded");
        }

        let caller = self.blockchain().get_caller();
        self.send().direct_egld(&caller, &egld_value);
        self.sold_amount()
            .update(|current| *current -= &payment.amount);
        self.egld_amount()
            .update(|current| *current -= &egld_swap_amount);
        self.fees().update(|current| *current += &fee);

        self.sell_token_event(
            &caller,
            &payment.amount,
            &egld_swap_amount,
            &self.token_id().get(),
            events::TokenEvent {
                egld_amount: self.egld_amount().get(),
                sold_amount: self.sold_amount().get(),
                timestamp: self.blockchain().get_block_timestamp(),
                fee,
                amount_min: egld_min.clone(),
            },
        );
    }

    #[endpoint(createLiquidityPool)]
    fn create_liquidity_pool(&self) -> ManagedAddress {
        require!(self.dex_threshold_reached().get(), "Threshold not reached");

        let lp_address = self.create_pair_proxy(self.token_id().get(), self.wegld_token_id().get());

        self.lp_address().set(&lp_address);
        self.lp_state().set(LpState::Created);

        self.create_liquidity_pool_event(
            &self.blockchain().get_caller(),
            self.token_id().get(),
            &lp_address,
            self.blockchain().get_block_epoch(),
        );

        lp_address
    }

    #[endpoint(issueLpToken)]
    fn issue_lp_token(&self) {
        let lp_state = self.lp_state().get();

        // Fallback in case async proxy call fails
        if lp_state == LpState::LpTokenIssued && !self.is_lp_token_issued() {
            self.lp_state().set(LpState::Created);
        }

        require!(
            self.lp_state().get() == LpState::Created,
            "Liquidity pool not created yet"
        );

        let lp_address = self.lp_address().get();

        self.lp_state().set(LpState::LpTokenIssued);

        self.issue_lp_token_proxy(
            lp_address,
            self.lp_token_display_name().get(),
            self.lp_token_ticker().get(),
            BigUint::from(ISSUE_TOKEN_COST),
        );
    }

    #[endpoint(setLocalRolesLpToken)]
    fn set_local_roles_lp_token(&self) {
        let lp_state = self.lp_state().get();

        require!(
            (lp_state == LpState::LpTokenIssued || lp_state == LpState::LocalRolesSet)
                && self.is_lp_token_issued(),
            "Liquidity pool token not issued yet"
        );

        self.lp_state().set(LpState::LocalRolesSet);

        let lp_address = self.lp_address().get();
        self.set_local_roles_lp_token_proxy(lp_address);
    }

    #[endpoint(addLiquidityAndEnableSwaps)]
    fn add_liquidity_and_enable_swaps(&self) {
        require!(
            self.lp_state().get() == LpState::LocalRolesSet,
            "Liquidity pool local roles not set yet"
        );

        let x0_constant = self.x0_constant().get();
        let k = self.k_constant().get();
        let egld_amount = self.egld_amount().get();
        let left_token_amount = BigUint::from(TOKEN_SUPPLY) * BigUint::from(DECIMALS_MULTIPLIER)
            - self.sold_amount().get();
        let wrap_amount =
            &(&x0_constant + &egld_amount) * &(&x0_constant + &egld_amount) * &left_token_amount
                / k;

        self.wrap_egld_proxy(wrap_amount.clone());

        let wrapped_egld_payment =
            EsdtTokenPayment::new(self.wegld_token_id().get(), 0, wrap_amount.clone());

        let lp_token_payment = self.add_initial_liquidity_proxy(
            self.lp_address().get(),
            self.token_id().get(),
            left_token_amount,
            wrapped_egld_payment,
        );

        let unlock_epoch = self.blockchain().get_block_epoch() + LOCK_TOKENS_DURATION;
        let locked_lp_token_payment = self.lock_tokens_proxy(unlock_epoch, lp_token_payment);

        let lp_address = self.lp_address().get();
        self.set_swap_enabled_by_user_proxy(lp_address.clone(), locked_lp_token_payment.clone());

        self.send().direct(
            &ManagedAddress::from(BURN_ADDRESS),
            &locked_lp_token_payment.token_identifier,
            locked_lp_token_payment.token_nonce,
            &locked_lp_token_payment.amount,
        );

        self.enable_swaps_event(
            &self.blockchain().get_caller(),
            self.blockchain().get_block_timestamp(),
        );

        self.lp_state().set(LpState::SetupCompleted);
        self.fees()
            .update(|current| *current += egld_amount - wrap_amount);
    }

    fn calculate_buy_amount(&self, egld_value_swap: &BigUint) -> BigUint {
        self.y0_constant().get()
            - self.k_constant().get()
                / (self.x0_constant().get() + &self.egld_amount().get() + egld_value_swap)
            - self.sold_amount().get()
    }

    fn calculate_sell_amount(&self, token_value: &BigUint) -> BigUint {
        let x0_constant = self.x0_constant().get();
        let k = self.k_constant().get();
        self.egld_amount().get()
            - ((&x0_constant * &k) / (k - &x0_constant * &(self.sold_amount().get() - token_value))
                - x0_constant)
    }

    fn calculate_last_buy(&self, dex_threshold: &BigUint, egld_value: &BigUint) -> BigUint {
        let x0_constant = self.x0_constant().get();
        let k = self.k_constant().get();
        let virtual_sell = (self.egld_amount().get() + egld_value)
            - ((&x0_constant * &k) / (k - &x0_constant * dex_threshold) - x0_constant);
        egld_value - &virtual_sell
    }

    #[view(isLpTokenIssued)]
    fn is_lp_token_issued(&self) -> bool {
        let lp_address = self.lp_address().get();
        let lp_token = self.get_lp_token_identifier_proxy(lp_address.clone());

        lp_token.is_valid_esdt_identifier()
    }

    #[only_owner]
    #[endpoint(retrieve)]
    fn retrieve(&self) {
        let caller = self.blockchain().get_caller();
        self.send().direct_egld(&caller, &self.fees().get());
        self.fees().set(BigUint::from(0u64));
    }
}
